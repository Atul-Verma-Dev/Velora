"""Pydantic schemas for the Velora UI support assistant."""

from typing import Literal

from pydantic import BaseModel, Field


class SupportChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    # The interface language the shopper is using, so the answer matches it.
    lang: Literal["en", "hi"] = "en"


class SupportChatResponse(BaseModel):
    reply: str
    model: str
