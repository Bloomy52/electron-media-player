import path from 'node:path';
import { rules } from './webpack.rules.mjs';

rules.push({
  test: /(?:ffmpeg-core\.(?:js|wasm)|pcm-worklet\.js)$/,
  type: 'asset/resource',
  generator: { filename: 'audio/[name][ext]' },
});

rules.push({ resourceQuery: /raw/, type: 'asset/source' });

rules.push({
  test: /\.ts$/,
  include: path.resolve('vendor/wmp-legacy-visualizers/src'),
  use: path.resolve('scripts/loaders/upstream-typescript.cjs'),
});

rules.push({
  test: /\.css$/,
  use: [{ loader: 'style-loader' }, { loader: 'css-loader' }],
});

export default {
  devtool: 'source-map',
  resolve: { extensions: ['.js', '.cjs', '.ts', '.json'] },
  module: {
    rules,
  },
};
