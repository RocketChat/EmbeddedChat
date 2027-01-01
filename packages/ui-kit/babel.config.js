module.exports = (api) => {
  const isTest = api.env('test');

  return {
    presets: [
      [
        '@babel/preset-env',
        {
          modules: isTest ? 'commonjs' : false,
          bugfixes: true,
          targets: isTest
            ? { node: 'current' }
            : { browsers: '> 0.25%, ie 11, not op_mini all, not dead' },
        },
      ],
      '@babel/preset-react',
      '@emotion/babel-preset-css-prop',
    ],
  };
};
