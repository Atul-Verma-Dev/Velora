"""Pydantic schemas for the dynamic translation endpoint."""

from typing import Literal

from pydantic import BaseModel, Field


class TranslateRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=40)
    target: Literal["hi"] = "hi"


class TranslateResponse(BaseModel):
    translations: dict[str, str]
