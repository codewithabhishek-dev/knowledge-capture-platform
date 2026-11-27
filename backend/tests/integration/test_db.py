import asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from dotenv import load_dotenv
import os

load_dotenv()

url = os.environ["DATABASE_URL"]

engine = create_async_engine(
    url, echo=True, pool_pre_ping=True # This means that the engine will check if the connection is still alive before using it 
)

async def test_connection():
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT version()"))
        print(result.scalar())

    await engine.dispose()

asyncio.run(test_connection())