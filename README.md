# Stake Rescue

Withdraw staked tokens when the project's staking website is dead, unverified on Etherscan, or geoblocked — by calling the **smart contract directly** from your browser wallet.

No backend. No keys stored. Client-side only.

**Live demo:** https://unstake.jamesgower.dev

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
4. **Withdraw + claim** — separate optional claim-rewards function (presets can define both)
5. **Custom mode** — paste any contract + ABI fragment + parameters
6. Links to contract / example stake tx on the block explorer

## Run locally

```bash
cd stake-rescue
npm run dev
```

Open http://localhost:8787

If port 8787 is already in use (another Python static server, etc.), stop that process or run on a different port:

```bash
python -m http.server 8788
```

Optional — local dev via Vercel CLI:

```bash
npm run dev:vercel
```

## Deploy (Vercel)

This repo is set up for [Vercel](https://vercel.com) static hosting (`vercel.json` — no build step).

```bash
npm run deploy
# or: vercel --prod
```

Connect the GitHub repo in the Vercel dashboard for automatic deploys on push.

Also works on **GitHub Pages** or **Cloudflare Pages** — publish this folder as static files.

## Custom (any token / contract)

Default mode — no preset required:

1. **Chain** — e.g. Ethereum (1)
2. **Staking contract** — the address you sent tokens *to* when staking
3. **Token** (optional) — ERC-20 address + decimals; shows wallet balance after connect
4. **Withdraw function ABI** — e.g. `function unstake(uint256 caveId, uint256 amount)` or `function emergencyWithdraw(uint256 pid)`
5. **Claim rewards** (optional) — second ABI if rewards must be claimed separately, e.g. `function claim(uint256 caveId)`
6. Parameters auto-generate from each ABI line. Fields named `amount` / `quantity` use **human token amounts** (not wei).

Connect wallet, then **Simulate & claim rewards** (if configured) and/or **Simulate & send withdraw**.

Presets in `presets.json` are optional shortcuts (MultiBit MUBI is one example).

## Deep link a preset

```
https://stake-rescue.vercel.app/?preset=multibit-mubi-ethereum
```

## Add a preset

Edit `presets.json`. Each preset needs:

| Field               | Purpose                                                       |
| ------------------- | ------------------------------------------------------------- |
| `id`                | URL slug for `?preset=` deep links                            |
| `name`, `chainName` | Dropdown label                                                |
| `contract`          | Staking contract address                                      |
| `chainId`           | EVM chain id                                                  |
| `explorer`          | Block explorer base URL (optional)                            |
| `abi`               | Withdraw function signature (array with one string)           |
| `function`          | Withdraw function name to call                                |
| `params`            | Withdraw form fields (`uint256`, `token` with decimals, etc.) |
| `token`             | Optional ERC-20 address, symbol, decimals                     |
| `exampleStakeTx`    | Help users find their amounts                                 |
| `notes`             | Short help text shown in the UI                               |
| `claim`             | Optional claim-rewards config (see below)                     |

Optional `claim` object:

| Field                 | Purpose                                                                                |
| --------------------- | -------------------------------------------------------------------------------------- |
| `abi`                 | Claim function signature, e.g. `function claim(uint256 caveId)`                        |
| `function`            | Claim function name                                                                    |
| `params`              | Claim form fields                                                                      |
| `shareWithdrawParams` | If `true`, matching param names (e.g. `caveId`, `pid`) are read from the withdraw form |

Example (MultiBit MUBI — claim then unstake):

```json
"claim": {
  "abi": "function claim(uint256 caveId)",
  "function": "claim",
  "shareWithdrawParams": true,
  "params": [
    {
      "name": "caveId",
      "type": "uint256",
      "label": "caveId (pool id)",
      "default": "1",
      "input": "number"
    }
  ]
}
```

Find parameters by opening your **stake** transaction on Etherscan and reading the decoded input (or raw hex).

## Disclaimer

Not financial or legal advice. You interact with smart contracts at your own risk. Always verify contract addresses. Scam "recovery" sites are common — this tool runs locally / on a site you trust, and never asks for your seed phrase.

## License

MIT
