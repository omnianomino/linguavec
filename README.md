# LinguaVec

Short address for the LinguaVec web app.

- https://omnianomino.github.io/linguavec/ opens the web app.
- https://omnianomino.github.io/linguavec/drive/ opens the Google Drive edition.
- https://omnianomino.github.io/linguavec/?add shows how to add the app to a phone's home screen with the LV icon.

Each page only forwards to the app (query and hash are passed through) and carries the app icon.

`app/` holds the app's own files, the same ones the LinguaVec artifact publishes. The web app's page
loads them from here each time it opens, so a new copy here is the update.
