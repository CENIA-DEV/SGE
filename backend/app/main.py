from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import api_router
from app.core.config import get_settings
from app.db import create_db_and_tables

settings = get_settings()

# Pydantic's built-in messages for its standard field constraints (min_length,
# ge, missing, enum, ...) are English-only and can't be localized via Field();
# custom validators (`raise ValueError("...")`) get their Spanish message
# prefixed with "Value error, ". Both leak into the UI verbatim otherwise, so
# every 422 response is rewritten here before it reaches the frontend.
_ERROR_TYPE_MESSAGES = {
    "missing": "Este campo es obligatorio.",
    "string_too_short": "El texto es demasiado corto.",
    "string_too_long": "El texto es demasiado largo.",
    "greater_than_equal": "El valor es menor al mínimo permitido.",
    "less_than_equal": "El valor supera el máximo permitido.",
    "enum": "El valor entregado no es una opción válida.",
    "json_invalid": "El formato enviado no es válido.",
}


def _translate_pydantic_error(error: dict) -> str:
    message = str(error.get("msg", ""))
    if message.startswith("Value error, "):
        return message.removeprefix("Value error, ")
    return _ERROR_TYPE_MESSAGES.get(error.get("type", ""), message)


async def _validation_error_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    detail = [_translate_pydantic_error(error) for error in exc.errors()]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": detail},
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    await create_db_and_tables()
    yield


def create_application() -> FastAPI:
    application = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        debug=settings.debug,
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_url],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(
        api_router,
        prefix=settings.api_v1_prefix,
    )

    application.add_exception_handler(RequestValidationError, _validation_error_handler)

    return application


app = create_application()
