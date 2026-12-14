import re
from datetime import datetime

from pydantic import BaseModel, Field, field_validator, model_validator

TIME_PATTERN = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


class BlockIn(BaseModel):
    weekday: int = Field(ge=0, le=6)  # 0 = Monday ... 6 = Sunday
    start: str
    end: str

    @field_validator("start", "end")
    @classmethod
    def valid_time(cls, value: str) -> str:
        if not TIME_PATTERN.match(value):
            raise ValueError("Time must look like 09:00")
        return value

    @model_validator(mode="after")
    def start_before_end(self):
        if self.start >= self.end:
            raise ValueError("Start must be before end")
        return self


class ScheduleIn(BaseModel):
    slot_minutes: int = 30
    blocks: list[BlockIn] = Field(default_factory=list, max_length=28)

    @field_validator("slot_minutes")
    @classmethod
    def allowed_length(cls, value: int) -> int:
        if value not in (10, 15, 20, 30, 45, 60):
            raise ValueError("Slot length must be 10, 15, 20, 30, 45 or 60 minutes")
        return value

    @model_validator(mode="after")
    def no_overlap(self):
        by_day: dict[int, list[BlockIn]] = {}
        for block in self.blocks:
            by_day.setdefault(block.weekday, []).append(block)
        for blocks in by_day.values():
            blocks.sort(key=lambda b: b.start)
            for first, second in zip(blocks, blocks[1:]):
                if second.start < first.end:
                    raise ValueError("Working blocks on the same day must not overlap")
        return self


class ScheduleOut(ScheduleIn):
    doctor_email: str
    updated_by: str | None = None
    updated_at: datetime | None = None


class SlotOut(BaseModel):
    start: datetime
    end: datetime