from pathlib import Path
from typing import List

from sqlalchemy import Column, Integer, String, Text, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "database.db"

engine = create_engine(f"sqlite:///{DATABASE_PATH.as_posix()}")
session_local = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    expire_on_commit=False,
)
Base = declarative_base()


class Note(Base):
    __tablename__ = "notes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String, index=True, nullable=False)
    content = Column(Text, nullable=False)


Base.metadata.create_all(bind=engine)


def get_db():
    db = session_local()
    try:
        yield db
    finally:
        db.close()


class NoteRepository:
    @staticmethod
    def get_notes_by_user(user_id: str) -> List[Note]:
        db = session_local()
        try:
            return (
                db.query(Note)
                .filter(Note.user_id == user_id)
                .order_by(Note.id.asc())
                .all()
            )
        finally:
            db.close()

    @staticmethod
    def search_notes(user_id: str, query: str) -> List[Note]:
        db = session_local()
        try:
            return (
                db.query(Note)
                .filter(Note.user_id == user_id, Note.content.ilike(f"%{query}%"))
                .order_by(Note.id.asc())
                .all()
            )
        finally:
            db.close()

    @staticmethod
    def delete_note(user_id: str, note_id: int) -> bool:
        db = session_local()
        try:
            note = db.query(Note).filter(Note.user_id == user_id, Note.id == note_id).first()
            if not note:
                return False
            db.delete(note)
            db.commit()
            return True
        finally:
            db.close()

    @staticmethod
    def create_note(user_id: str, content: str) -> Note:
        db = session_local()
        try:
            note = Note(user_id=user_id, content=content)
            db.add(note)
            db.commit()
            db.refresh(note)
            return note
        finally:
            db.close()
