# First-time setup on an iPhone

You need the Google account that owns the workbook. Do the Google part in Safari, signed in to that account only.

## 1. Create the Google sign-in

1. Open [Google's Personal mode page](https://console.cloud.google.com/auth/overview/personal). Personal mode is for apps only you use, so there's no review, no "unverified app" warning and no weekly expiry.
2. Under **Personal mode project**, choose **Create a new project**.
3. For the application type, choose **Web application**.
4. Under **Authorized JavaScript origins**, add `https://adrianducao.github.io`
5. Under **Authorized redirect URIs**, add `https://adrianducao.github.io/finance/` with the slash at the end.
6. Accept the terms and tap **Continue**.
7. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`. Ignore the client secret: the app never uses it, so don't paste it anywhere.

If the page doesn't ask for origins, finish it, then open [Clients](https://console.cloud.google.com/auth/clients), tap your client and add them there.

**Only one person can use a Personal mode app.** It can't be changed later. If a second person will sign in with their own Google account, use the standard setup with the **External** audience instead, and press **Publish app** so sign-ins don't expire every 7 days. Each of you will see an "unverified app" warning the first time.

## 2. Turn on Google Sheets

Open the [Google Sheets API page](https://console.cloud.google.com/apis/library/sheets.googleapis.com), check that the project you just made is selected at the top, and tap **Enable**.

## 3. Put the app on your Home Screen

1. Open https://adrianducao.github.io/finance/ in Safari.
2. Tap **Share**, then **Add to Home Screen**. If you see **Open as Web App**, leave it on.
3. Open **Ducao Holdings** from the Home Screen. Set it up there, not in Safari, because each keeps its own copy.
4. Paste the client ID and the link to your workbook, then tap **Continue with Google**. Allow access to Google Sheets.

## Moving to another phone, or adding the app again

The name and icon on the Home Screen are fixed when you add the app. To change them, add it again. The new copy starts empty, so first make sure nothing is waiting to be sent, then tap **More > Settings > Copy my setup** and paste that into the client ID box in the new copy.

## Using it on a computer

1. On the phone, tap **More > Settings > Copy my setup** and send it to yourself.
2. On the computer, open https://adrianducao.github.io/finance/ in Chrome, Edge or Safari.
3. Paste it into the **Google client ID** box. It fills both boxes. Click **Continue with Google** and pick the account that owns the workbook.

Nothing changes in Google's settings. The computer starts read-only: turn on **Settings > Save entries to the workbook** there too if you want to log from it. Entries that haven't been sent stay on the device you typed them on. Only set it up on a computer you trust, because it keeps a copy of your numbers.

## Always-on sync

Google's sign-in lasts an hour, and some browsers won't renew it without a tap. To stop signing in for good, open **Settings > Always-on sync** on a computer and follow the steps there. Then choose **Copy link for another device** and paste it in the same place on the phone. The link opens the workbook to whoever has it, so keep it to yourself. To cancel it, archive the deployment in Apps Script.

## If something goes wrong

- **The Google window doesn't come back:** tap **Use a full-page sign-in instead**.
- **`origin_mismatch` or `redirect_uri_mismatch`:** compare the two addresses in step 1 letter by letter. Google can take from 5 minutes to a few hours to apply a change.
- **It keeps asking you to sign in:** the redirect address in step 1 must be exactly right, and the browser must be signed in to Google. If you use more than one Google account there, fill in **Settings > Google email**.
- **`client_user_mismatch`:** you signed in with a different Google account from the one that made the project.
- **"The Google Sheets API isn't turned on":** do step 2, then wait a few minutes.

## Saving to the workbook

The app starts read-only. Entries you make stay on the phone, so you can check the numbers first. When you're ready, turn on **More > Settings > Save entries to the workbook**. Google asks once more, this time for editing.
