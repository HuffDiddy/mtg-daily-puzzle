# Vote collector setup (about ten minutes, once)

1. Create a new Google Sheet in your Drive, for example "MTG puzzle votes". It stays private to you.
2. In the Sheet: Extensions > Apps Script. Delete the sample code, paste all of `votes.gs`, and save.
3. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy, then authorise it
   (Google warns that the app isn't verified: Advanced > Go to project). Copy the Web app URL.
4. Put the URL in `config.js` (`VOTE_URL: "https://script.google.com/macros/s/.../exec"`), or send it to Claude.
5. Test: open the site, vote on the sample, and check that a row appears in the `votes` tab.

Notes
- Nicknames stay in this Sheet. The site publishes counts and reasons; the mtg-core repo keeps counts and reasons
  without names.
- If you change votes.gs later: Deploy > Manage deployments > edit > Version: New version (the URL stays the same).
