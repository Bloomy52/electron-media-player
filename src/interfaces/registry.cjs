const wmp8 = require('./wmp8.cjs');
const wmp7 = require('./wmp7.cjs');
const presentations = [wmp7, wmp8];
function getPresentation(id) {
  return presentations.find((item) => item.id === id) || wmp8;
}
module.exports = { presentations, getPresentation };
