"""
CampusSync Guardian — local embedding service (Phase 4 §5).

Groq does not serve embeddings, so the guardian pairs Groq's LLM with this
separate embedder: a 384-dim sentence-transformers MiniLM behind one tiny
endpoint. Point the Next.js app at it with EMBEDDINGS_URL=http://localhost:8001.

Run with:
    pip install sentence-transformers fastapi "uvicorn[standard]"
    uvicorn embedder:app --host 0.0.0.0 --port 8001

If this service is down, the guardian degrades gracefully to deterministic /
filter-only retrieval — nothing breaks (spec §1.7).
"""

from typing import List

from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="CampusSync Embedder")

_model = None


def model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer

        # 384-dim, small and fast — matches vector(384) in the schema.
        _model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
    return _model


class EmbedRequest(BaseModel):
    texts: List[str]


@app.post("/embed")
def embed(req: EmbedRequest):
    texts = [t[:4000] for t in req.texts[:32]]
    vectors = model().encode(texts, normalize_embeddings=True)
    return {"embeddings": [v.tolist() for v in vectors]}


@app.get("/health")
def health():
    return {"ok": True, "dim": 384}
