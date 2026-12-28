"""Offline translation worker. The parent owns the pipes, no network listener."""
import json
import sys
from pathlib import Path
import ctranslate2
import sentencepiece as spm

model = Path(sys.argv[1])
codec = spm.SentencePieceProcessor(model_file=str(model/'sentencepiece.bpe.model'))
engine = ctranslate2.Translator(str(model), device="cpu", compute_type="int8", intra_threads=3)
for line in sys.stdin:
    try:
        src, dst, text = json.loads(line)
        parts = codec.encode(text, out_type=str)
        if len(parts) > 400:
            raise ValueError("split this message")
        tokens = [f"__{src}__", *parts, "</s>"]
        result = engine.translate_batch([tokens], target_prefix=[[f"__{dst}__"]],
                                        no_repeat_ngram_size=3, beam_size=4, max_decoding_length=512)
        out = result[0].hypotheses[0][1:]
        if len(out) >= 510:
            raise ValueError("truncated")
        print(json.dumps(codec.decode(out)), flush=True)
    except Exception:
        print("null", flush=True)

