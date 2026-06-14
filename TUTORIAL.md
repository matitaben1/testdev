# testdev Tutorial

## Bahasa Indonesia

Jalankan `npm install`, `npm run build`, lalu `npm link`. Setelah itu gunakan `testdev` untuk menu interaktif atau pilih perintah langsung:

```bash
testdev local .
testdev web https://example.com
testdev solana <PROGRAM_ID>
testdev solana <MINT_ADDRESS> --token
testdev account <ACCOUNT_ADDRESS>
testdev tx <TRANSACTION_SIGNATURE>
testdev test .
testdev agent http://localhost:3000
```

Gunakan `--json` untuk output mesin, `--ci` untuk menggagalkan CI ketika ada temuan critical/high, dan `--min-score 80` untuk menetapkan skor minimum.

## English

Run `npm install`, `npm run build`, then `npm link`. Use `testdev` for the interactive menu or invoke a command directly with the examples above.

Use `--json` for machine-readable output, `--ci` to fail on critical/high findings, and `--min-score 80` to enforce a minimum score.
