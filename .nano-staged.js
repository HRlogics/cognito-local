module.exports = {
  // A function entry gets no file names appended, which tsc 7 needs (it refuses file args when
  // tsconfig.json exists). nano-staged passes quoted args twice, so paths go unquoted and a
  // checkout path with spaces breaks biome here. Quote them once this bug is fixed:
  // https://github.com/usmanyunusov/nano-staged/issues/67
  "*.ts": ({ filenames }) => [`biome check --write ${filenames.join(" ")}`, "tsc --noEmit"],
  "README.md": "doctoc --update-only --maxlevel 3 --minlevel 2 --notitle",
};
