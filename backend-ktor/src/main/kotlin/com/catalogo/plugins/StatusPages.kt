package com.catalogo.plugins

import com.catalogo.dto.ErrorResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.response.respond
import org.jetbrains.exposed.exceptions.ExposedSQLException

class BadRequestException(message: String) : RuntimeException(message)
class NotFoundException(message: String) : RuntimeException(message)
class ConflictException(message: String) : RuntimeException(message)

fun Application.configureStatusPages() {
    install(StatusPages) {
        exception<BadRequestException> { call, cause ->
            call.respond(HttpStatusCode.BadRequest, ErrorResponse("BAD_REQUEST", cause.message ?: "Solicitud inválida"))
        }
        exception<IllegalArgumentException> { call, cause ->
            call.respond(HttpStatusCode.BadRequest, ErrorResponse("VALIDATION_ERROR", cause.message ?: "Datos inválidos"))
        }
        exception<NotFoundException> { call, cause ->
            call.respond(HttpStatusCode.NotFound, ErrorResponse("NOT_FOUND", cause.message ?: "Recurso no encontrado"))
        }
        exception<ConflictException> { call, cause ->
            call.respond(HttpStatusCode.Conflict, ErrorResponse("DUPLICATE_NAME_KEY", cause.message ?: "Registro duplicado"))
        }
        exception<ExposedSQLException> { call, cause ->
            // 23505 = unique_violation en PostgreSQL
            if (cause.sqlState == "23505") {
                call.respond(HttpStatusCode.Conflict, ErrorResponse("DUPLICATE_KEY", "Ya existe un registro con esa clave"))
            } else {
                call.respond(HttpStatusCode.InternalServerError, ErrorResponse("DATABASE_ERROR", "Error al procesar la operación"))
            }
        }
        exception<Throwable> { call, _ ->
            call.respond(HttpStatusCode.InternalServerError, ErrorResponse("INTERNAL_ERROR", "Error interno del servidor"))
        }
    }
}
