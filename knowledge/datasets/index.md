# Data assets

* [PlayerSaves](player-saves-table.md) - One item per signed-in player holding that player's whole game save and its revision number.
* [Player user pool](player-pool.md) - The Cognito user pool swarm-season-<stage>-players that holds optional player accounts on each AWS game stage.
* [Game save](game-save.md) - The versioned JSON save that holds a player's yard, progress, Credits, purchase ledger, and settings.
* [Local storage keys](local-storage-keys.md) - The browser localStorage keys that the game writes, and what each one holds.
* [Monetization config](monetization-config.md) - The RevenueCat and AdMob identifiers in src/monetization/config.ts; on 2027-01-01 the checkout still used the Test Store, placeholder store keys, and Google test ad IDs.
