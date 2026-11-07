import { rules } from './webpack.rules.mjs';

rules.push({
  test: /(?:ffmpeg-core\.(?:js|wasm)|pcm-worklet\.js)$/,
  type: 'asset/resource',
  generator: { filename: 'audio/[name][ext]' },
});

rules.push({
  test: /\.css$/,
  use: [{ loader: 'style-loader' }, { loader: 'css-loader' }],
});

export default {
  devtool: 'source-map',
  module: {
    rules,
  },
};
