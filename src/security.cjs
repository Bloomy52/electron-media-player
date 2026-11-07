const path = require('node:path');
function rendererAsset(root, requestURL) {
  const url = new URL(requestURL);
  if (
    url.protocol !== 'wmp:' ||
    url.hostname !== 'app' ||
    decodeURIComponent(url.pathname).includes('\0')
  )
    throw new Error('Unknown application host');
  const file = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
  if (!file.startsWith(`${path.resolve(root)}${path.sep}`))
    throw new Error('Invalid application asset');
  return file;
}
module.exports = { rendererAsset };
