# Bundled model: potion-base-8M

`vectors.bin` and `vocab.txt` are derived from **potion-base-8M** by MinishLab
(Stephan Tulkens and Thomas van Dongen), <https://huggingface.co/minishlab/potion-base-8M>,
a [Model2Vec](https://github.com/MinishLab/model2vec) static embedding model distilled from
[BAAI/bge-base-en-v1.5](https://huggingface.co/BAAI/bge-base-en-v1.5). It is released under the MIT License.

Changes made for this extension (see `scripts/build-model.mjs`): the float32 embedding matrix was
quantised to int8 with one float32 scale per token, and the tokenizer vocabulary was saved as plain text.
No code from the original project is included. The tokenizer and inference are reimplemented in
`src/shared/vectors.js`.

```
MIT License

Copyright (c) 2024 Stephan Tulkens and Thomas van Dongen (MinishLab)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
