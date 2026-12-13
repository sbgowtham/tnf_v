# SQL Arcade 🕹️

40 animated SQL games with **easy / medium / hard** levels (120 in all). Every row is a token and every clause is a machine: watch the query run, predict the row count first, then try the query yourself in a live SQLite playground.

Live at `/sql-games/` on TableNotFound.

| # | Game | Concepts |
|---|------|----------|
| 01 | Pizza Patrol | WHERE · AND · OR · IN · BETWEEN |
| 02 | Baggage Claim | ORDER BY · multi-key sort · LIMIT · OFFSET |
| 03 | Candy Factory | GROUP BY · COUNT · SUM · AVG · HAVING |
| 04 | Train Yard | INNER JOIN · LEFT JOIN · anti-join |
| 05 | Haunted Hostel | NULL · IS NULL · COALESCE · COUNT(col) |
| 06 | Rocket Rankings | ROW_NUMBER · RANK · DENSE_RANK · PARTITION BY |
| 07 | Cargo River | SUM OVER · LAG · moving-average frames |
| 08 | Claw Arcade | DISTINCT · UNION · UNION ALL · EXCEPT |
| 09 | Spy Agency | scalar subquery · IN (subquery) · correlated |
| 10 | Cake Studio | CASE WHEN · bucketing · conditional SUM |
| 11 | Badge Scanner | LIKE · % and _ wildcards · NOT LIKE |
| 12 | Parcel Post | dates · strftime · julianday |
| 13 | Fishing Derby | MIN · MAX · COUNT(DISTINCT) · GROUP BY 2 columns |
| 14 | Assembly Line | derived tables · CTE · chained CTEs |
| 15 | Office Tower | self JOIN · LEFT self join · compare to manager |
| 16 | Rescue Tower | WITH RECURSIVE · anchor + recursive step |
| 17 | Outfit Mixer | CROSS JOIN · filtered combos · missing pairs |
| 18 | Marathon Finish | NTILE · LEAD · FIRST_VALUE |
| 19 | Library Desk | INSERT · UPDATE · DELETE |
| 20 | Sign Painter | TRIM · UPPER · LENGTH · SUBSTR · \|\| |
| 21 | Juice Bar | computed columns · ROUND · integer division |
| 22 | Guest List | IN · NOT IN NULL trap · NOT EXISTS |
| 23 | Pet Shelter | EXISTS · NOT EXISTS · scalar subquery |
| 24 | School Merger | LEFT · RIGHT · FULL OUTER JOIN |
| 25 | Movie Night | 3-table JOINs · filter across tables |
| 26 | Food Trucks | LEFT JOIN + GROUP BY · COUNT(*) vs COUNT(col) |
| 27 | Weather Station | HAVING · aggregate FILTER (WHERE …) |
| 28 | Exam Hall | PERCENT_RANK · CUME_DIST · top X% |
| 29 | Pie Shop | SUM OVER () · PARTITION BY · % of total |
| 30 | Streak Tracker | gaps & islands · day − ROW_NUMBER() |
| 31 | Sensor Logs | dedup · ROW_NUMBER per partition · HAVING COUNT > 1 |
| 32 | Bus Depot | UNION ALL unpivot · UNION dedup |
| 33 | Phone Book | COALESCE chains · NULLIF · COUNT |
| 34 | Band Lineup | GROUP_CONCAT · ORDER BY inside · DISTINCT |
| 35 | Coin Sorter | CAST · typeof · text vs number sorting |
| 36 | Gym Membership | date() modifiers · julianday |
| 37 | Stock Ticker | LAG PARTITION BY · daily change · best day |
| 38 | Leaderboard | INSERT OR IGNORE · ON CONFLICT DO UPDATE |
| 39 | Savings Jar | running balance · CTE filter · summary |
| 40 | Delivery Median | median with ROW_NUMBER + COUNT OVER |

## Files
- `index.html`: arcade hub (filters by track, shows progress)
- `NN-*.html`: one page per game. The dataset, SQL and the **expected answer computed by real SQLite** sit in the `#game-data` JSON block; the scene animation is the inline script.
- `kit.js`: reusable scene choreographies (pipeline, groups, lineup, joins) used by games 21–40
- `engine.js`: shared engine (task-queue entities, SQL typing + highlighting, row-count prediction, result check, playground)
- `arcade.css`, `list.js`: shared styles and the game catalogue
- `sql-wasm.js`, `sql-wasm.wasm`: [sql.js](https://github.com/sql-js/sql.js) 1.11.0 (MIT) for the in-browser playground

No build step and no backend. Progress and coins are stored in `localStorage` (`sqlarcade:*`).

## Verification
Every level's animated result is compared with the answer SQLite returned for the same SQL (exact order when the query has a top-level `ORDER BY`, otherwise as a multiset). The page shows `✔ matches SQLite` under the result table. All 120 levels were run in headless Chrome with zero console errors.

## Author
Made by **Gowtham**. Follow on [LinkedIn (sbgowtham)](https://www.linkedin.com/in/sbgowtham/) and [X (@gowthamdata)](https://x.com/gowthamdata).
