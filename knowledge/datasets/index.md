# Data assets

* [PlayerSaves](player-saves-table.md) - One item per signed-in player holding that player's whole game save and its revision number.
* [Player user pool](player-pool.md) - The Cognito user pool swarm-season-<stage>-players that holds optional player accounts on each AWS game stage.
* [Game save](game-save.md) - The versioned JSON save that holds a player's yard, progress, Credits, purchase ledger, and settings.
* [Local storage keys](local-storage-keys.md) - The browser localStorage keys that the game writes, and what each one holds.
