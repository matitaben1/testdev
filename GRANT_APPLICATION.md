# Agentic Engineering Grant Application

Submission form: https://superteam.fun/earn/grants/agentic-engineering

## Step 1: Basics

**Project Title**
> testdev: Unified Developer Auditor for Solana and Web Apps

**One Line Description**
> A unified CLI that audits repositories, websites, Solana programs, live project execution, and browser behavior through one finding model and 0-100 health score.

**TG username**
> https://t.me/matitaben

**Wallet Address**
> BcnARqoLPvUikZrZNRZcSqVW8fVWzFAXxBYVUiRiNo3Z

## Step 2: Details

**Project Details**
> Developers normally need separate tools for dependency scanning, code quality, website security, Solana inspection, build verification, smoke testing, and browser QA. Those tools produce unrelated reports and severity models, making it difficult to answer a basic release question consistently: is this project healthy enough to ship?
>
> testdev packages five domains into one Node.js and TypeScript CLI: static repository auditing, deployed website checks, read-only Solana program/token/account/transaction diagnostics, real project execution with route smoke tests, and LLM-guided Playwright exploration. Every engine returns the same finding shape with severity, rule, message, and optional fix, then feeds a shared 0-100 score and A-F grade. JSON output, critical/high CI gates, and minimum-score policies make the same results usable by developers, pipelines, and coding agents.
>
> Its Solana-native layer checks mint, freeze, and upgrade authorities; inspects account ownership and state; and diagnoses failed transactions from Anchor errors, custom program errors, compute usage, CPI metadata, and raw logs. The project was built with Codex through an agentic engineering workflow and includes a detailed AI session transcript. The next phase will harden diagnostics, expand test fixtures, improve Token-2022 support, and gather feedback from Solana developers.

**Deadline**
> July 5, 2026, 11:59 PM Asia/Calcutta (proposed)

**Proof of Work**
> Current local implementation contains 14 TypeScript files and approximately 979 lines of TypeScript across 8 CLI commands. `npm test` builds the project and passes all 3 transaction-log diagnosis tests. The account inspector and transaction debugger were also verified against Solana mainnet RPC data. The CLI currently supports `solana`, `account`, and `tx` commands with custom RPC configuration, JSON output, CI gates, account metadata, transaction logs, compute-unit reporting, CPI metadata, and common error diagnosis.
>
> GitHub repository: https://github.com/matitaben1/testdev
>
> Public demo and documentation: https://github.com/matitaben1/testdev
>
> AI development transcript: `codex-session.jsonl` in the project root.

**Personal X Profile**
> https://x.com/matitaben

**Personal GitHub Profile**
> https://github.com/matitaben1

**Colosseum Crowdedness Score**
> Primary score: 257 — Solana Data and Monitoring Infrastructure (257 projects, 31 winners; 12.1% winner rate). testdev also overlaps with Solana AI Agent Infrastructure (325 projects, 14 winners; 4.3% winner rate) through its LLM browser-testing engine, but its primary category is developer diagnostics and monitoring. Screenshot: https://drive.google.com/file/d/1E4azQ2rH1PoWhO9MBDG-RMHivZn41Tv-/view?usp=sharing

Generate the score at https://colosseum.com/copilot, capture the result, and upload the screenshot with public link access.

**AI Session Transcript**
> Attach `codex-session.jsonl` from the project root.

## Step 3: Milestones

**Goals and Milestones**
> 1. June 18, 2026: publish the repository with installation instructions, architecture notes, a license, and reproducible build and test commands.
> 2. June 23, 2026: expand transaction diagnostics with fixture-based coverage for Anchor constraints, signer errors, ownership errors, blockhash expiry, compute exhaustion, and custom program errors.
> 3. June 28, 2026: improve Solana account and token inspection with Token-2022 identification, token-account metadata, rent information, and clearer cluster/RPC failure handling.
> 4. July 2, 2026: produce a short public demo showing account inspection and successful and failed transaction analysis against devnet or mainnet.
> 5. July 5, 2026: release version 0.2.0, collect developer feedback, and submit the final project links and evidence.

**Primary KPI**
> At least 10 Solana developers independently run testdev against an account or transaction, with at least 5 providing recorded feedback or a reproducible diagnostic result by July 5, 2026.

**Final Tranche Checkbox**
> I understand that receiving the final tranche requires submitting the Colosseum project link, public GitHub repository, and AI subscription receipt.

## Submission Checklist

- Push the complete project to the currently empty public GitHub repository.
- Add a short demo video or animated walkthrough to the repository README.
- Confirm the Google Drive screenshot uses "Anyone with the link: Viewer" access.
- Attach `codex-session.jsonl`.
- Prepare the AI subscription receipt for the final tranche.
