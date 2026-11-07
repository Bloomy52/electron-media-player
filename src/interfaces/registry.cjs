const wmp8 = require('./wmp8.cjs');
const presentations = [wmp8];
function getPresentation(id) {
  return presentations.find((item) => item.id === id) || wmp8;
}
module.exports = { presentations, getPresentation };
