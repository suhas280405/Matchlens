# Deployed-only static match collection

The Render Docker frontend build enables `VITE_STATIC_MATCH_PREVIEWS=true`.
Normal local Vite development and builds leave it unset, preserving the full
existing backend catalog, match selection and over/replay controls.

The deployed UI displays RCB–MI (`1529297`) plus four static archive previews:
CSK–GT 2023 final (`1370353`), MI–CSK 2019 final (`1181768`),
SRH–KKR 2024 final (`1426312`) and RCB–DC 2024 (`1426300`).
Dates, teams and venues were copied from the existing DuckDB match archive.
No scores or outcomes are invented or displayed.

Preview cards open a native accessible dialog with basic details, a clear
static-preview message, and an explicit button to open the RCB–MI demo.
Opening or closing a preview performs no replay/API/model action. Only that
explicit demo button opens the working featured match. The deployed backend
still exposes only one playable replay; session isolation is unchanged.

Validation: 46 frontend tests passed, including local catalog identity/preservation,
five unique displayed matches, exactly one playable match, and four static cards.
Both normal local and deployment-mode frontend builds passed.
