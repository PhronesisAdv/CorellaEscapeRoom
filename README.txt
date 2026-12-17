Corella Bank: 90 Days - files

index.html                     The game
stats.html                     Your private stats page (game.phronesisadvisory.com/stats.html)
netlify/functions/track.mjs    Saves anonymous plays and clicks
netlify/functions/stats.mjs    Sends totals to the stats page (needs your STATS_KEY)
package.json                   Tells Netlify to install its storage library
netlify.toml                   Netlify settings

ONE-OFF SETUP FOR TRACKING
1. In Netlify: Site configuration > Environment variables > Add a variable.
   Key: STATS_KEY   Value: a long private passphrase only you know.
2. Upload all of these files and the "netlify" folder to GitHub (Add file > Upload files),
   keeping the folder structure, then Commit changes.
3. Open game.phronesisadvisory.com/stats.html, enter your passphrase, click Show stats.

UPDATING THE GAME LATER
Upload just index.html to GitHub and commit. Netlify redeploys in about a minute.

TRACKING SOURCES
Add ?utm_source=luma (or linkedin, substack, website) to the game link you share,
for example https://game.phronesisadvisory.com/?utm_source=luma

What is collected: anonymous visits, how far each player gets, which answer type they
chose (strong, partly, weak), the ending, and clicks on masterclass, invoice, waitlist
and book links. No cookies, no names, no emails, no IP addresses are stored.
