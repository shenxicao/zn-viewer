# Third-party code included in ZN Viewer

- **Zstandard 1.5.7 decoder**, Copyright (c) 2016-present, Yann Collet, Facebook, Inc. BSD License; full text at the top of `src/zstd_wasm.js`.
- **jxrlib** (JPEG XR decoder, commit 1ef17dd), Copyright (c) Microsoft Corp. BSD 2-Clause License; full text at the top of `src/jxr_wasm.js`. From https://github.com/4creators/jxrlib, compiled by `dev/jxr/build.sh`.
- **zstddec 0.3.4**, Copyright (c) Don McCurdy. MIT License, below.
- **fzstd 0.1.1**, Copyright (c) 2020 Arjun Barrett. MIT License, below.
- **GelFigure 2.0.3**, Copyright (c) 2026 poplarity and GelFigure contributors; Copyright (c) 2026 BiosickQiuence for modifications. MIT License, full text in `gel/LICENSE.txt`. Included unchanged as `gel/GelFigure.html`, from https://github.com/BiosickQiuence/GelFigure.
- **Noto Serif SC** (a subset inside GelFigure), Copyright Adobe. SIL Open Font License 1.1, full text in `gel/FONT_LICENSE.txt`.
- **jsfive 0.4.2** (reads HDF5, for NWB recordings), from https://github.com/usnistgov/jsfive. In the public domain. It is based in large part on **pyfive**, Copyright (c) 2016 Jonathan J. Helmus, BSD License, text at the end, and contains **pako 2.1.0**, Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn, MIT License, below, and parts of zlib, (C) 1995-2013 Jean-loup Gailly and Mark Adler, zlib License. Included as `src/jsfive.js`.

## MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## BSD License of pyfive

Copyright (c) 2016 Jonathan J. Helmus
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

    * Redistributions of source code must retain the above copyright
       notice, this list of conditions and the following disclaimer.

    * Redistributions in binary form must reproduce the above
       copyright notice, this list of conditions and the following
       disclaimer in the documentation and/or other materials provided
       with the distribution.

    * Neither the name of the developers nor the names of any
       contributors may be used to endorse or promote products derived
       from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
