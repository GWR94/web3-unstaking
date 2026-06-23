# Stake Rescue

Withdraw staked tokens when the project's staking website is dead, unverified on Etherscan, or geoblocked — by calling the **smart contract directly** from your browser wallet.

No backend. No keys stored. Client-side only.

## The problem

Many DeFi staking frontends die while the **on-chain contract still works**:

- Marketing site loads but "Launch App" is broken
- Etherscan shows **no Read/Write Contract** (unverified implementation)
- MEW geoblocks UK users
- Phantom / Keplr hijack `window.ethereum` when you have multiple extensions

Users who staked years ago are stuck unless they know how to encode `unstake()` themselves.

## What this does

1. **Presets** for known dead stakes (starting with MultiBit MUBI on Ethereum)
2. **EIP-6963 wallet picker** — MetaMask / Rabby / Trust, filters Keplr & Phantom
3. **Simulate** (`estimateGas`) before you pay gas
4. **Custom mode** — paste any contract + ABI fragment + parameters
5. Links to contract / example stake tx on the block explorer

## Run locally

```bash
cd stake-rescue
npm run dev
```

Open http://localhost:8787

Deploy anywhere static files work: **GitHub Pages**, **Vercel**, **Cloudflare Pages** — just publish this folder.

## Custom (any token / contract)

Default mode — no preset required:

1. **Chain** — e.g. Ethereum (1)
2. **Staking contract** — the address you sent tokens *to* when staking
3. **Token** (optional) — ERC-20 address + decimals; shows wallet balance after connect
4. **Function ABI** — e.g. `function unstake(uint256 caveId, uint256 amount)` or `function emergencyWithdraw(uint256 pid)`
5. Parameters auto-generate from the ABI line. Fields named `amount` / `quantity` use **human token amounts** (not wei).

Presets in `presets.json` are optional shortcuts (MultiBit MUBI is one example).

## Deep link a preset

```
https://your-domain.example/?preset=multibit-mubi-ethereum
```

## Add a preset

Edit `presets.json`. Each preset needs:

| Field | Purpose |
|-------|---------|
| `contract` | Staking contract address |
| `chainId` | EVM chain id |
| `abi` | One function signature string |
| `function` | Function name to call |
| `params` | Form fields (`uint256`, `token` with decimals, etc.) |
| `exampleStakeTx` | Help users find their amounts |

Find parameters by opening your **stake** transaction on Etherscan and reading the decoded input (or raw hex).

## Split into its own repo

This folder is self-contained:

```bash
cd stake-rescue
git init
git add .
git commit -m "Initial stake-rescue static site"
gh repo create stake-rescue --public --source=. --push
```

Then enable GitHub Pages (root `/`) or connect Vercel.

## Disclaimer

Not financial or legal advice. You interact with smart contracts at your own risk. Always verify contract addresses. Scam "recovery" sites are common — this tool runs locally / on a site you trust, and never asks for your seed phrase.

## License

MIT
