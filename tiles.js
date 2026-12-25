/* ADD SALES HERE. Save, commit, push.
   at     "F6"
   name, ticker, image (500 × 500 px WebP), link (https://), about, color, hold:true
*/
const GRID = { cols: 30, rows: 20 };  // 600 tiles. Changing dimensions can invalidate sold coordinates.
const PRICE = 0.1;        // SOL per tile at the outer edge
const CENTER_PRICE = 0.15; // SOL per tile in the middle (price rises toward the center)

const SALES = [];
