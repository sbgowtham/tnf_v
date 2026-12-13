# SQL Arcade 🕹️

10 animated SQL games with **easy / medium / hard** levels (30 in all). Every row is a token and every clause is a machine: watch the query run, predict the row count first, then try the query yourself in a live SQLite playground.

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

## Files
- `index.html`: arcade hub (filters by track, shows progress)
- `NN-*.html`: one page per game. The dataset, SQL and the **expected answer computed by real SQLite** sit in the `#game-data` JSON block; the scene animation is the inline script.
- `engine.js`: shared engine (task-queue entities, SQL typing + highlighting, row-count prediction, result check, playground)
- `arcade.css`, `list.js`: shared styles and the game catalogue
- `sql-wasm.js`, `sql-wasm.wasm`: [sql.js](https://github.com/sql-js/sql.js) 1.11.0 (MIT) for the in-browser playground

No build step and no backend. Progress and coins are stored in `localStorage` (`sqlarcade:*`).

## Verification
Every level's animated result is compared with the answer SQLite returned for the same SQL (exact order when the query has a top-level `ORDER BY`, otherwise as a multiset). The page shows `✔ matches SQLite` under the result table. All 30 levels were run in headless Chrome with zero console errors.
