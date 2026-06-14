# Solana RPC Setup

The Solana audit resolves its RPC endpoint in this order:

1. The `--rpc <url>` command option
2. `TESTDEV_RPC`
3. `SOLANA_RPC_URL`
4. The public mainnet-beta endpoint

The public endpoint is rate-limited. For regular use, configure a dedicated provider such as Helius:

```bash
export TESTDEV_RPC="https://mainnet.helius-rpc.com/?api-key=YOUR_KEY"
testdev solana <PROGRAM_ID>
```

On PowerShell:

```powershell
$env:TESTDEV_RPC = "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY"
testdev solana <PROGRAM_ID>
```

Use `--token` when the supplied address is an SPL mint.
