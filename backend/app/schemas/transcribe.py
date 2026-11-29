"""Pydantic schemas for the speech-to-text endpoint."""

from pydantic import BaseModel


class TranscriptionResponse(BaseModel):
    text: str
