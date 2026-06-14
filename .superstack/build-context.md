{
  "project": {
    "name": "testdev",
    "description": "TypeScript CLI for auditing projects, websites, and Solana targets"
  },
  "solana": {
    "goal": "Provide read-only account inspection, program audits, and failed transaction diagnostics"
  },
  "debug": {
    "issues_resolved": [
      {
        "error": "Upgradeable program audit derived ProgramData as a PDA",
        "cause": "ProgramData is stored in the upgradeable program account data",
        "fix": "Read the ProgramData public key from bytes 4 through 35"
      }
    ],
    "last_debug_session": "2026-06-14T12:30:00Z"
  }
}
