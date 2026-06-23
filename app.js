import {
  BrowserProvider,
  Contract,
  Interface,
  parseUnits,
  formatUnits,
} from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const CHAIN_HEX = {
  1: "0x1",
  56: "0x38",
  137: "0x89",
  42161: "0xa4b1",
  10: "0xa",
  8453: "0x2105",
};

const EXPLORERS = {
  1: "https://etherscan.io",
  56: "https://bscscan.com",
  137: "https://polygonscan.com",
  42161: "https://arbiscan.io",
  10: "https://optimistic.etherscan.io",
  8453: "https://basescan.org",
};

const DEFAULT_ABI = "function unstake(uint256 caveId, uint256 amount)";

const EVM_RDNS = new Set([
  "io.metamask",
  "io.metamask.flask",
  "io.rabby",
  "com.trustwallet.app",
  "com.brave.wallet",
  "com.coinbase.wallet",
]);

const BLOCKED_RDNS = new Set([
  "app.phantom",
  "app.keplr",
  "app.keplr.wallet",
  "io.keplr",
  "com.leapwallet",
]);

const presetSelect = document.getElementById("presetSelect");
const presetNotes = document.getElementById("presetNotes");
const presetLinks = document.getElementById("presetLinks");
const chainIdEl = document.getElementById("chainId");
const contractEl = document.getElementById("contract");
const tokenAddressEl = document.getElementById("tokenAddress");
const tokenSymbolEl = document.getElementById("tokenSymbol");
const tokenDecimalsEl = document.getElementById("tokenDecimals");
const abiEl = document.getElementById("abi");
const functionNameEl = document.getElementById("functionName");
const paramsRoot = document.getElementById("paramsRoot");
const tokenBalance = document.getElementById("tokenBalance");
const walletSelectEl = document.getElementById("walletSelect");
const connectBtn = document.getElementById("connectBtn");
const sendBtn = document.getElementById("sendBtn");
const statusEl = document.getElementById("status");

let presets = [];
let activePresetId = "custom";
let paramsLocked = false;
let provider;
let signer;
let account;
const walletOptions = [];

function setStatus(text) {
  statusEl.textContent = text;
}

function formatErr(err) {
  return (
    err?.info?.error?.message ||
    err?.data?.message ||
    err?.shortMessage ||
    err?.message ||
    String(err)
  );
}

function explorerBase() {
  const chainId = Number(chainIdEl.value);
  return EXPLORERS[chainId] || "https://etherscan.io";
}

function isTokenAmountParam(name, type) {
  if (!type.startsWith("uint")) return false;
  return /amount|qty|quantity|tokens|value|shares/i.test(name);
}

function parseFunctionName(abiLine) {
  const match = abiLine.trim().match(/^function\s+([A-Za-z0-9_]+)/);
  return match?.[1] || "";
}

function parseAbiParams(abiLine) {
  const match = abiLine.trim().match(/function\s+[A-Za-z0-9_]+\s*\(([^)]*)\)/);
  if (!match) return [];
  const decimals = Number(tokenDecimalsEl.value || "18");
  return match[1]
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part, index) => {
      const bits = part.split(/\s+/);
      const type = bits[0];
      const name = bits[1] || `arg${index}`;
      const tokenLike = isTokenAmountParam(name, type);
      return {
        name,
        type,
        label: tokenLike ? `${name} (human token amount)` : name,
        input: tokenLike ? "token" : type.startsWith("uint") || type.startsWith("int") ? "number" : "text",
        decimals: tokenLike ? decimals : undefined,
        default: "",
      };
    });
}

function walletLabel(info, eth) {
  if (info?.name && info?.rdns) return `${info.name} (${info.rdns})`;
  if (info?.name) return info.name;
  if (eth?.isRabby) return "Rabby";
  if (eth?.isTrust || eth?.isTrustWallet) return "Trust Wallet";
  if (eth?.isMetaMask) return "MetaMask";
  return "Wallet";
}

function isBlocked(info, eth) {
  const rdns = (info?.rdns || "").toLowerCase();
  const name = (info?.name || "").toLowerCase();
  if (BLOCKED_RDNS.has(rdns)) return true;
  if (/keplr|phantom|leap|solflare/.test(name) || /keplr|phantom|leap/.test(rdns)) {
    return true;
  }
  return Boolean(eth?.isKeplr || eth?.isPhantom);
}

function isAllowedEvmWallet(info, eth) {
  if (isBlocked(info, eth)) return false;
  const rdns = (info?.rdns || "").toLowerCase();
  if (rdns && EVM_RDNS.has(rdns)) return true;
  if (rdns) return false;
  if (eth?.isRabby || eth?.isTrust || eth?.isTrustWallet) return true;
  if (eth?.isMetaMask && !eth?.isKeplr) return true;
  return false;
}

function addWalletOption(eth, info, id) {
  if (!eth || !isAllowedEvmWallet(info, eth)) return;
  const rdns = (info?.rdns || id).toLowerCase();
  if (walletOptions.some((w) => w.rdns === rdns)) return;
  walletOptions.push({ id, rdns, eth, info, label: walletLabel(info, eth) });
}

async function discoverWallets() {
  walletOptions.length = 0;

  const announced = await new Promise((resolve) => {
    const found = [];
    const onAnnounce = (event) => found.push(event.detail);
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      resolve(found);
    }, 500);
  });

  for (const { info, provider: eth } of announced) {
    addWalletOption(eth, info, info.uuid);
  }

  if (!walletOptions.length) {
    const legacy = window.ethereum?.providers?.length
      ? window.ethereum.providers
      : window.ethereum
        ? [window.ethereum]
        : [];
    legacy.forEach((eth, i) => addWalletOption(eth, eth.providerInfo || null, `legacy-${i}`));
  }

  walletSelectEl.innerHTML = "";
  if (!walletOptions.length) {
    walletSelectEl.innerHTML = '<option value="">No EVM wallet detected</option>';
    return;
  }

  for (const opt of walletOptions) {
    const el = document.createElement("option");
    el.value = opt.id;
    el.textContent = opt.label;
    walletSelectEl.appendChild(el);
  }
  walletSelectEl.value = walletOptions[0].id;
}

function getSelectedWallet() {
  const match = walletOptions.find((w) => w.id === walletSelectEl.value);
  if (!match) throw new Error("Select a wallet from the dropdown.");
  return match;
}

async function ensureChain(eth) {
  const expected = CHAIN_HEX[Number(chainIdEl.value)];
  if (!expected) throw new Error("Unsupported chain selected.");
  const chainId = await eth.request({ method: "eth_chainId" });
  if (chainId !== expected) {
    throw new Error(
      `Wrong network. Switch wallet to chain ${chainIdEl.value} (${chainIdEl.selectedOptions[0].text}).`
    );
  }
}

function renderParams(defs) {
  paramsRoot.innerHTML = "";
  if (!defs.length) {
    paramsRoot.innerHTML = '<p class="muted">Enter a function ABI line to generate parameters.</p>';
    return;
  }

  for (const def of defs) {
    const row = document.createElement("div");
    row.className = "row";
    const label = document.createElement("label");
    label.textContent = def.label || def.name;
    label.htmlFor = `param-${def.name}`;
    const input = document.createElement("input");
    input.id = `param-${def.name}`;
    input.dataset.paramName = def.name;
    input.dataset.paramType = def.type;
    input.dataset.paramInput = def.input || "text";
    if (def.decimals != null) input.dataset.decimals = String(def.decimals);
    input.type = def.input === "number" ? "number" : "text";
    input.placeholder = def.type;
    if (def.default != null && def.default !== "") input.value = def.default;
    row.append(label, input);
    paramsRoot.appendChild(row);
  }
}

function syncParamsFromAbi({ preserveValues = false } = {}) {
  if (paramsLocked) return;
  const previous = preserveValues
    ? Object.fromEntries(
        [...paramsRoot.querySelectorAll("input[data-param-name]")].map((el) => [
          el.dataset.paramName,
          el.value,
        ])
      )
    : {};

  const fn = parseFunctionName(abiEl.value);
  if (fn) functionNameEl.value = fn;

  const defs = parseAbiParams(abiEl.value);
  renderParams(defs);

  for (const input of paramsRoot.querySelectorAll("input[data-param-name]")) {
    const saved = previous[input.dataset.paramName];
    if (saved != null && saved !== "") input.value = saved;
  }
}

function getTokenConfig() {
  const address = tokenAddressEl.value.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return null;
  return {
    address,
    symbol: tokenSymbolEl.value.trim() || "TOKEN",
    decimals: Number(tokenDecimalsEl.value || "18"),
  };
}

function applyPreset(preset) {
  activePresetId = preset.id;
  paramsLocked = true;
  chainIdEl.value = String(preset.chainId);
  contractEl.value = preset.contract;
  abiEl.value = preset.abi[0];
  functionNameEl.value = preset.function;
  presetNotes.textContent = preset.notes || "";

  if (preset.token) {
    tokenAddressEl.value = preset.token.address;
    tokenSymbolEl.value = preset.token.symbol || "";
    tokenDecimalsEl.value = String(preset.token.decimals ?? 18);
  }

  const base = preset.explorer || EXPLORERS[preset.chainId] || "";
  const links = [];
  if (base) {
    links.push(`<a href="${base}/address/${preset.contract}" target="_blank" rel="noopener">Staking contract</a>`);
  }
  if (preset.exampleStakeTx && base) {
    links.push(
      `<a href="${base}/tx/${preset.exampleStakeTx}" target="_blank" rel="noopener">Example stake tx</a>`
    );
  }
  if (preset.token?.address && base) {
    links.push(
      `<a href="${base}/token/${preset.token.address}" target="_blank" rel="noopener">Token</a>`
    );
  }
  presetLinks.innerHTML = links.join(" · ");

  renderParams(preset.params);
}

function applyCustomDefaults() {
  activePresetId = "custom";
  paramsLocked = false;
  presetNotes.textContent = "Enter staking contract, token, and function details below.";
  presetLinks.innerHTML = "";
  if (!abiEl.value.trim()) abiEl.value = DEFAULT_ABI;
  if (!functionNameEl.value.trim()) functionNameEl.value = "unstake";
  syncParamsFromAbi();
}

function parseParamValue(inputEl) {
  const type = inputEl.dataset.paramType;
  const raw = inputEl.value.trim();
  if (type.startsWith("uint") || type.startsWith("int")) {
    if (inputEl.dataset.paramInput === "token") {
      const decimals = Number(inputEl.dataset.decimals || tokenDecimalsEl.value || "18");
      return parseUnits(raw || "0", decimals);
    }
    return BigInt(raw || "0");
  }
  if (type === "bool") return raw === "true" || raw === "1";
  if (type === "address") return raw;
  return raw;
}

function collectArgs() {
  const inputs = [...paramsRoot.querySelectorAll("input[data-param-name]")];
  return inputs.map((el) => parseParamValue(el));
}

function buildInterface() {
  const fragment = abiEl.value.trim();
  if (!fragment) throw new Error("ABI function line is required.");
  return new Interface([fragment]);
}

async function refreshTokenBalance() {
  const token = getTokenConfig();
  if (!provider || !account || !token) {
    tokenBalance.textContent = token
      ? "Connect wallet to check balance"
      : "Enter token address to check balance";
    return;
  }
  const erc20 = new Contract(
    token.address,
    ["function balanceOf(address) view returns (uint256)"],
    provider
  );
  const bal = await erc20.balanceOf(account);
  tokenBalance.textContent = `${formatUnits(bal, token.decimals)} ${token.symbol}`;
}

async function loadPresets() {
  const res = await fetch("./presets.json");
  presets = await res.json();
  presetSelect.innerHTML = '<option value="custom">Custom — enter your own</option>';
  for (const preset of presets) {
    const opt = document.createElement("option");
    opt.value = preset.id;
    opt.textContent = `${preset.name} — ${preset.chainName}`;
    presetSelect.appendChild(opt);
  }

  const fromUrl = new URLSearchParams(location.search).get("preset");
  const initial = presets.find((p) => p.id === fromUrl);
  if (initial) {
    presetSelect.value = initial.id;
    applyPreset(initial);
  } else {
    presetSelect.value = "custom";
    applyCustomDefaults();
  }
}

presetSelect.addEventListener("change", () => {
  if (presetSelect.value === "custom") {
    applyCustomDefaults();
    return;
  }
  const preset = presets.find((p) => p.id === presetSelect.value);
  if (preset) applyPreset(preset);
});

abiEl.addEventListener("input", () => syncParamsFromAbi({ preserveValues: true }));
tokenDecimalsEl.addEventListener("change", () => syncParamsFromAbi({ preserveValues: true }));

connectBtn.addEventListener("click", async () => {
  try {
    const selected = getSelectedWallet();
    const eth = selected.eth;
    account = (await eth.request({ method: "eth_requestAccounts" }))[0];
    await ensureChain(eth);
    provider = new BrowserProvider(eth);
    signer = await provider.getSigner();
    sendBtn.disabled = false;
    await refreshTokenBalance();
    setStatus(
      `Connected: ${account}\nWallet: ${selected.label}\nChain: ${chainIdEl.selectedOptions[0].text}\n\n` +
        `Staking contract: ${contractEl.value.trim() || "(not set)"}\n` +
        `Token: ${tokenAddressEl.value.trim() || "(not set)"}`
    );
  } catch (err) {
    setStatus(`Connect failed: ${formatErr(err)}`);
  }
});

sendBtn.addEventListener("click", async () => {
  try {
    if (!signer) throw new Error("Connect wallet first.");
    const contract = contractEl.value.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(contract)) {
      throw new Error("Invalid staking contract address.");
    }

    const iface = buildInterface();
    const fn = functionNameEl.value.trim();
    const args = collectArgs();
    const data = iface.encodeFunctionData(fn, args);

    setStatus(`Simulating ${fn} on ${contract}…`);

    try {
      const gas = await signer.estimateGas({ to: contract, data });
      setStatus(
        `Simulation OK (gas ~${gas.toString()}).\n\n` +
          `Confirm the transaction in your wallet (must show native gas fee).`
      );
    } catch (simErr) {
      throw new Error(
        `Simulation failed — tx would revert:\n${formatErr(simErr)}\n\n` +
          `Check chain, contract, function name, and parameters (copy from your stake tx).`
      );
    }

    const tx = await signer.sendTransaction({ to: contract, data });
    const base = explorerBase();
    setStatus(`Sent: ${tx.hash}\nWaiting for confirmation…`);
    const receipt = await tx.wait();
    await refreshTokenBalance();
    setStatus(
      `Confirmed in block ${receipt.blockNumber}.\n` +
        `${base}/tx/${tx.hash}\n\n` +
        `Staking contract: ${base}/address/${contract}`
    );
  } catch (err) {
    setStatus(`Failed:\n${formatErr(err)}`);
  }
});

discoverWallets();
loadPresets().catch((err) => setStatus(`Could not load presets: ${formatErr(err)}`));
