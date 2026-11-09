const wmp8 = require('./wmp8.cjs');
const wmp7 = require('./wmp7.cjs');
const wmp9 = require('./wmp9.cjs');
const wmp10 = require('./wmp10.cjs');
const wmp11 = require('./wmp11.cjs');
const wmp12 = require('./wmp12.cjs');
const presentations = [wmp7, wmp8, wmp9, wmp10, wmp11, wmp12];
function getPresentation(id) {
  return presentations.find((item) => item.id === id) || wmp8;
}
module.exports = { presentations, getPresentation };
