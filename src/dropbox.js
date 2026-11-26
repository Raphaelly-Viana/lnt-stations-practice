
import { Dropbox, DropboxAuth } from 'dropbox';

const APP_KEY = import.meta.env.VITE_DROPBOX_APP_KEY;
const REDIRECT_URI = import.meta.env.VITE_DROPBOX_REDIRECT_URI;

const auth = new DropboxAuth({
  clientId: APP_KEY
});

// Start secure Dropbox authentication using PKCE.
export async function connectDropbox() {
  if (!APP_KEY || !REDIRECT_URI) {
    throw new Error('Dropbox configuration is missing.');
  }

  const state = crypto.randomUUID();

  const authUrl = await auth.getAuthenticationUrl(
    REDIRECT_URI,
    state,
    'code',
    'online',
    undefined,
    undefined,
    true
  );

  sessionStorage.setItem(
    'dropbox_code_verifier',
    auth.getCodeVerifier()
  );

  sessionStorage.setItem('dropbox_oauth_state', state);

  window.location.assign(authUrl.toString());
}

// Complete authentication after Dropbox redirects back.
export async function handleDropboxCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');

  if (!code) return false;

  const verifier = sessionStorage.getItem(
    'dropbox_code_verifier'
  );

  const expectedState = sessionStorage.getItem(
    'dropbox_oauth_state'
  );

  if (
    !verifier ||
    !expectedState ||
    params.get('state') !== expectedState
  ) {
    throw new Error('Invalid Dropbox authentication session.');
  }

  auth.setCodeVerifier(verifier);

  const response = await auth.getAccessTokenFromCode(
    REDIRECT_URI,
    code
  );

  sessionStorage.setItem(
    'dropbox_access_token',
    response.result.access_token
  );

  sessionStorage.removeItem('dropbox_code_verifier');
  sessionStorage.removeItem('dropbox_oauth_state');

  window.history.replaceState(
    {},
    document.title,
    window.location.pathname
  );

  return true;
}

// Check whether a Dropbox session exists.
export function isDropboxConnected() {
  return Boolean(
    sessionStorage.getItem('dropbox_access_token')
  );
}

// Create an authenticated Dropbox client.
export function getDropboxClient() {
  const accessToken = sessionStorage.getItem(
    'dropbox_access_token'
  );

  if (!accessToken) {
    throw new Error('Dropbox is not connected.');
  }

  return new Dropbox({ accessToken });
}

// Disconnect the local Dropbox session.
export function disconnectDropbox() {
  sessionStorage.removeItem('dropbox_access_token');
}

// Retrieve files and folders from Dropbox.
export async function listDropboxFiles(path = '') {
  const dbx = getDropboxClient();

  let response = await dbx.filesListFolder({ path });
  const entries = [...response.result.entries];

  while (response.result.has_more) {
    response = await dbx.filesListFolderContinue({
      cursor: response.result.cursor
    });

    entries.push(...response.result.entries);
  }

  return entries;
}
