# Triage Labels

The ticket skills (`to-spec`, `to-tickets`) mark a finished ticket with one role. This file maps that role to the label string used in this repo's issue tracker.

| Role in the skills | Label in our tracker | Meaning                                 |
| ------------------ | -------------------- | --------------------------------------- |
| `ready-for-agent`  | `ready-for-agent`    | Fully specified, ready for an AFK agent |

When a skill mentions the role, use the label string from this table. Edit the right-hand column to match whatever vocabulary you actually use.

## Wayfinder labels

`wayfinder` labels its map and child tickets with these. `gh issue create --label` refuses a label the repository does not have, so create them with the triage label during setup.

| Label                 | Marks                                   |
| --------------------- | --------------------------------------- |
| `wayfinder:map`       | The single issue that maps an effort    |
| `wayfinder:research`  | A child ticket answered by reading      |
| `wayfinder:prototype` | A child ticket answered by a prototype  |
| `wayfinder:grilling`  | A child ticket answered by an interview |
| `wayfinder:task`      | Manual work that unblocks a decision    |
