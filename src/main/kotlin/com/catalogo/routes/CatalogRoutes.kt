package com.catalogo.routes

import com.catalogo.dto.CategoryRequest
import com.catalogo.dto.ProductRequest
import com.catalogo.dto.SyncPushPullRequest
import com.catalogo.dto.SyncResponse
import com.catalogo.plugins.BadRequestException
import com.catalogo.plugins.NotFoundException
import com.catalogo.repository.CategoryRepository
import com.catalogo.repository.ProductRepository
import com.catalogo.service.SyncService
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import java.time.OffsetDateTime
import java.time.ZoneOffset


fun Application.configureCatalogRoutes(
    categoryRepo: CategoryRepository = CategoryRepository(),
    productRepo: ProductRepository = ProductRepository(),
    syncService: SyncService = SyncService()
) {
    routing {
        get("/health") {
            call.respond(mapOf("status" to "ok", "service" to "catalogo-ktor-backend"))
        }

        route("/api") {
            route("/categories") {
                get {
                    
                    val includeDeleted = call.request.queryParameters["includeDeleted"] == "true"
                    call.respond(categoryRepo.findAll(includeDeleted))
                }

                post {
                    
                    val request = call.receive<CategoryRequest>()
                    val created = categoryRepo.create(request)
                    call.respond(HttpStatusCode.Created, created)
                }

                put("/{id}") {
                    
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    val request = call.receive<CategoryRequest>()
                    call.respond(categoryRepo.update(id, request))
                }

                delete("/{id}") {
                    
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    call.respond(categoryRepo.softDelete(id))
                }
            }

            route("/products") {
                get {
                    
                    val search = call.request.queryParameters["search"]
                    val barcode = call.request.queryParameters["barcode"]
                    val categoryId = call.request.queryParameters["categoryId"]
                    val includeDeleted = call.request.queryParameters["includeDeleted"] == "true"
                    call.respond(productRepo.findAll(search, barcode, categoryId, includeDeleted))
                }

                get("/{id}") {
                    
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    val product = productRepo.findById(id)
                        ?: throw NotFoundException("Producto '$id' no encontrado")
                    call.respond(product)
                }

                post {
                    
                    val request = call.receive<ProductRequest>()
                    val created = productRepo.create(request)
                    call.respond(HttpStatusCode.Created, created)
                }

                put("/{id}") {
                    
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    val request = call.receive<ProductRequest>()
                    call.respond(productRepo.update(id, request))
                }

                delete("/{id}") {
                    
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    call.respond(productRepo.softDelete(id))
                }
            }

            // Sincronización delta offline-first: GET /api/sync?since=2026-12-20T00:00:00Z
            get("/sync") {
                
                val sinceRaw = call.request.queryParameters["since"]?.trim()?.takeIf { it.isNotEmpty() }
                val since = sinceRaw?.let {
                    runCatching { OffsetDateTime.parse(it) }
                        .getOrElse { throw BadRequestException("Parámetro 'since' inválido; usa formato ISO-8601") }
                }

                val categories = categoryRepo.findUpdatedSince(since)
                val products = productRepo.findUpdatedSince(since)

                call.respond(
                    SyncResponse(
                        serverTime = OffsetDateTime.now(ZoneOffset.UTC).toString(),
                        since = since?.toString(),
                        categories = categories,
                        products = products
                    )
                )
            }

            // Sincronización bidireccional (subida + bajada en una sola transacción)
            post("/sync") {
                val request = call.receive<SyncPushPullRequest>()
                val response = syncService.syncPushPull(request)
                call.respond(response)
            }
        }
    }
}
