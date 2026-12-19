# Review priorities

Treat lost schema changes, migration drift or a disabled verification path as release blockers. Check fresh and existing databases with disposable fixtures. Test both Claude and Codex entrypoints with malformed input and a failed repair.

Review the exact PR head independently of its author. Cite the file and line, affected behavior and reproducible evidence. Flag all instances of a repeated defect. Check changes to acceptance tests, workflows, permissions and hook registrations against the protected baseline. A comment cannot authorize a deployment or credential change.

Focus follow-up review on the new diff and unresolved issues. Leave routine formatting to CI and limit minor style comments to five. Require evidence of repair or a documented reason to dismiss each finding. The reviewer cannot approve its own changes or override the merge policy.
