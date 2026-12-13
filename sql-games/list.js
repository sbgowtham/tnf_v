/* SQL Arcade — game catalogue (shared by the hub and every game page) */
window.SQL_ARCADE_GAMES = [
  {n:1,  slug:'01-pizza-patrol',   title:'Pizza Patrol',    concept:'WHERE · AND · OR · IN · BETWEEN', track:'Beginner',     accent:'#ff7a1a', icon:'🍕', blurb:'Scanner gates on a pizza conveyor decide which pies make it to the delivery box.'},
  {n:2,  slug:'02-baggage-claim',  title:'Baggage Claim',   concept:'ORDER BY · multi-key · LIMIT · OFFSET', track:'Beginner', accent:'#22e4ff', icon:'🧳', blurb:'Suitcases circle the carousel, then a sorting rack lines them up and a crane skips the first few.'},
  {n:3,  slug:'03-candy-factory',  title:'Candy Factory',   concept:'GROUP BY · COUNT · SUM · AVG · HAVING', track:'Beginner', accent:'#ff4fa3', icon:'🍬', blurb:'A robot arm drops every candy into its colour jar. One jar = one row.'},
  {n:4,  slug:'04-train-yard',     title:'Train Yard',      concept:'INNER JOIN · LEFT JOIN · anti-join', track:'Intermediate', accent:'#ffcc33', icon:'🚂', blurb:'Wagons couple to the engine whose id matches. Orphans end up in Lost & Found.'},
  {n:5,  slug:'05-haunted-hostel', title:'Haunted Hostel',  concept:'NULL · IS NULL · COALESCE · COUNT(col)', track:'Intermediate', accent:'#a78bfa', icon:'👻', blurb:'Every NULL is a ghost. Learn which SQL operations can see them and which walk right through.'},
  {n:6,  slug:'06-rocket-rankings',title:'Rocket Rankings', concept:'ROW_NUMBER · RANK · DENSE_RANK · PARTITION BY', track:'Advanced', accent:'#3bff9e', icon:'🚀', blurb:'Rockets launch to their score. Ties share a podium step, or do they?'},
  {n:7,  slug:'07-cargo-river',    title:'Cargo River',     concept:'SUM OVER · LAG · moving average frames', track:'Advanced', accent:'#38bdf8', icon:'🛳️', blurb:'Barges unload day by day while a window frame slides down the river.'},
  {n:8,  slug:'08-claw-arcade',    title:'Claw Arcade',     concept:'DISTINCT · UNION · UNION ALL · EXCEPT', track:'Intermediate', accent:'#f472b6', icon:'🧸', blurb:'Two claw machines dump toys into a de-duplicating press.'},
  {n:9,  slug:'09-spy-agency',     title:'Spy Agency',      concept:'Scalar subquery · IN (subquery) · correlated', track:'Advanced', accent:'#ef4444', icon:'🕵️', blurb:'The briefing room computes a number first, then a laser line decides which agents pass.'},
  {n:10, slug:'10-cake-studio',    title:'Cake Studio',     concept:'CASE WHEN · bucketing · conditional SUM', track:'Intermediate', accent:'#fbbf24', icon:'🎂', blurb:'Cakes roll through a CASE machine: the first WHEN that matches stamps the sticker.'},
];
