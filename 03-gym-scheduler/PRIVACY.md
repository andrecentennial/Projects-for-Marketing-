# BreakBoard data notice — DRAFT

> Draft for planning. An employer using BreakBoard is responsible for its staff's data; have this reviewed with the employer's HR and privacy staff.

BreakBoard reads only **name, employee code, work area and shift times** from a schedule export. It ignores every other column in a Dayforce export.
- The web planner works in the browser. If someone matches the columns by hand, that browser remembers the column headings, never staff data.
- The command-line version keeps everything on the supervisor's computer.
- A hosted version would store schedules only as long as needed to plan breaks, in Canada, and delete them on request.
- Never commit a real staff export to this repository. The sample file uses made-up names.
