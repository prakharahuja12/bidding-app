---
name: csv-import-export
description: Use for any CSV upload, validation report, or CSV export code (juniors, seniors, login codes, audit log, results). Handles encoding, row errors, and CSV injection.
---
# CSV import and export
Import: use a real CSV parser (csv-parse or papaparse; verify). Handle BOM and UTF-8. Juniors columns: name, rank, skills (optional), branch, bio. Seniors: name, budget (optional).
Validate and report BEFORE saving: duplicate rows, missing rank, unknown rank label (CSV may use internal code like P1; display label is Tier 1), empty names. Error format per row: row number, column, problem, how to fix. Save nothing until the admin confirms the valid set.
Export: escape any cell starting with = + - @ (prefix with a single quote), quote fields with commas or newlines, include a header row. Test with hostile fixtures (=HYPERLINK(...), +cmd, @SUM).
