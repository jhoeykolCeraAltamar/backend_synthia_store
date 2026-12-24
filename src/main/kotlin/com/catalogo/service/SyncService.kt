package com.catalogo.service

import com.catalogo.config.DatabaseFactory.dbQuery
import com.catalogo.db.ProductCategoriesTable
import com.catalogo.db.ProductsTable
import com.catalogo.dto.CategoryResponse
import com.catalogo.dto.ProductResponse
import com.catalogo.dto.SyncAppliedSummary
import com.catalogo.dto.SyncConflict
import com.catalogo.dto.SyncPushPullRequest
import com.catalogo.dto.SyncPushPullResponse
import com.catalogo.plugins.BadRequestException
import com.catalogo.util.TextNormalizer
import org.jetbrains.exposed.sql.JoinType
import org.jetbrains.exposed.sql.ResultRow
import org.jetbrains.exposed.sql.SortOrder
import org.jetbrains.exposed.sql.andWhere
import org.jetbrains.exposed.sql.insert
import org.jetbrains.exposed.sql.selectAll
import org.jetbrains.exposed.sql.update
import java.time.OffsetDateTime
import java.time.ZoneOffset

/**
 * Sincronización bidireccional (subida + bajada) en una sola transacción:
 * 1. Aplica cambios de categorías primero (resolución Last-Write-Wins por updated_at).
 * 2. Aplica cambios de productos resolviendo remapeo de category_id y FK nula si la categoría fue borrada.
 * 3. Devuelve todos los cambios con updated_at > since (incluyendo borrados lógicos).
 */
class SyncService {

    suspend fun syncPushPull(request: SyncPushPullRequest): SyncPushPullResponse = dbQuery {
        val serverTime = OffsetDateTime.now(ZoneOffset.UTC)
        val since = request.since?.trim()?.takeIf { it.isNotEmpty() }?.let {
            parseTimestamp(it, "since")
        }

        var categoriesCreated = 0
        var categoriesUpdated = 0
        var categoriesDeleted = 0
        var productsCreated = 0
        var productsUpdated = 0
        var productsDeleted = 0

        val conflicts = mutableListOf<SyncConflict>()
        val categoryIdMap = mutableMapOf<String, String>()
        val productIdMap = mutableMapOf<String, String>()

        // 1. Subida de categorías
        for (cat in request.categories) {
            val cleanName = cat.name.trim()
            if (cleanName.isBlank()) {
                throw BadRequestException("Todas las categorías en /api/sync requieren un campo 'name' no vacío")
            }

            val nameKey = TextNormalizer.toNameKey(cleanName)
            val clientId = cat.id?.trim()?.takeIf { it.isNotEmpty() }
                ?: "cat-${TextNormalizer.toSlugId(cleanName)}"
            val clientCreatedAt = cat.createdAt?.trim()?.takeIf { it.isNotEmpty() }
                ?.let { parseTimestamp(it, "categories.createdAt") } ?: serverTime
            val clientUpdatedAt = cat.updatedAt?.trim()?.takeIf { it.isNotEmpty() }
                ?.let { parseTimestamp(it, "categories.updatedAt") } ?: serverTime
            val clientDeletedAt = cat.deletedAt?.trim()?.takeIf { it.isNotEmpty() }
                ?.let { parseTimestamp(it, "categories.deletedAt") }

            val existingById = ProductCategoriesTable.selectAll()
                .where { ProductCategoriesTable.id eq clientId }
                .singleOrNull()
            val existingByNameKey = if (existingById == null) {
                ProductCategoriesTable.selectAll()
                    .where { ProductCategoriesTable.nameKey eq nameKey }
                    .singleOrNull()
            } else {
                null
            }
            val existing = existingById ?: existingByNameKey

            if (existing == null) {
                ProductCategoriesTable.insert {
                    it[id] = clientId
                    it[name] = cleanName
                    it[ProductCategoriesTable.nameKey] = nameKey
                    it[createdAt] = clientCreatedAt
                    it[updatedAt] = serverTime
                    it[deletedAt] = clientDeletedAt
                }
                if (clientDeletedAt != null) categoriesDeleted++ else categoriesCreated++
            } else {
                val targetId = existing[ProductCategoriesTable.id]
                if (targetId != clientId) {
                    categoryIdMap[clientId] = targetId
                }

                val serverUpdatedAt = existing[ProductCategoriesTable.updatedAt]
                if (clientUpdatedAt.toInstant().isBefore(serverUpdatedAt.toInstant())) {
                    conflicts += SyncConflict(
                        entity = "category",
                        clientId = clientId,
                        serverId = targetId,
                        reason = "SERVER_NEWER",
                        serverUpdatedAt = serverUpdatedAt.toString()
                    )
                    continue
                }

                // Si renombra hacia un name_key ocupado por otro registro, reporta conflicto sin abortar el lote
                val keyOwner = ProductCategoriesTable.selectAll()
                    .where { ProductCategoriesTable.nameKey eq nameKey }
                    .singleOrNull()
                if (keyOwner != null && keyOwner[ProductCategoriesTable.id] != targetId) {
                    conflicts += SyncConflict(
                        entity = "category",
                        clientId = clientId,
                        serverId = keyOwner[ProductCategoriesTable.id],
                        reason = "DUPLICATE_NAME_KEY",
                        serverUpdatedAt = keyOwner[ProductCategoriesTable.updatedAt].toString()
                    )
                    categoryIdMap[clientId] = keyOwner[ProductCategoriesTable.id]
                    continue
                }

                ProductCategoriesTable.update({ ProductCategoriesTable.id eq targetId }) {
                    it[name] = cleanName
                    it[ProductCategoriesTable.nameKey] = nameKey
                    it[updatedAt] = serverTime
                    it[deletedAt] = clientDeletedAt
                }

                if (clientDeletedAt != null) {
                    // Mantiene la regla: al borrar categoría, los productos quedan con category_id = NULL
                    ProductsTable.update({ ProductsTable.categoryId eq targetId }) {
                        it[categoryId] = null
                        it[updatedAt] = serverTime
                    }
                    categoriesDeleted++
                } else {
                    categoriesUpdated++
                }
            }
        }

        // 2. Subida de productos
        for (prod in request.products) {
            val cleanName = prod.name.trim()
            if (cleanName.isBlank()) {
                throw BadRequestException("Todos los productos en /api/sync requieren un campo 'name' no vacío")
            }

            val nameKey = TextNormalizer.toNameKey(cleanName)
            val clientId = prod.id?.trim()?.takeIf { it.isNotEmpty() }
                ?: TextNormalizer.toSlugId(cleanName)
            val clientCreatedAt = prod.createdAt?.trim()?.takeIf { it.isNotEmpty() }
                ?.let { parseTimestamp(it, "products.createdAt") } ?: serverTime
            val clientUpdatedAt = prod.updatedAt?.trim()?.takeIf { it.isNotEmpty() }
                ?.let { parseTimestamp(it, "products.updatedAt") } ?: serverTime
            val clientLastSeenAt = prod.lastSeenAt?.trim()?.takeIf { it.isNotEmpty() }
                ?.let { parseTimestamp(it, "products.lastSeenAt") } ?: serverTime
            val clientDeletedAt = prod.deletedAt?.trim()?.takeIf { it.isNotEmpty() }
                ?.let { parseTimestamp(it, "products.deletedAt") }

            // Remapea category_id si la categoría se fusionó por name_key y valida que siga activa
            val rawCatId = prod.categoryId?.trim()?.takeIf { it.isNotEmpty() }
            val mappedCatId = rawCatId?.let { categoryIdMap[it] ?: it }
            val resolvedCategoryId = mappedCatId?.let { cid ->
                val catRow = ProductCategoriesTable.selectAll()
                    .where { ProductCategoriesTable.id eq cid }
                    .singleOrNull()
                if (catRow != null && catRow[ProductCategoriesTable.deletedAt] == null) cid else null
            }

            val existingById = ProductsTable.selectAll()
                .where { ProductsTable.id eq clientId }
                .singleOrNull()
            val existingByNameKey = if (existingById == null) {
                ProductsTable.selectAll()
                    .where { ProductsTable.nameKey eq nameKey }
                    .singleOrNull()
            } else {
                null
            }
            val existing = existingById ?: existingByNameKey

            if (existing == null) {
                ProductsTable.insert {
                    it[id] = clientId
                    it[name] = cleanName
                    it[ProductsTable.nameKey] = nameKey
                    it[aliases] = prod.aliases
                    it[defaultUnit] = prod.defaultUnit.trim().ifBlank { "unidad" }
                    it[lastPrice] = prod.lastPrice
                    it[costPrice] = prod.costPrice
                    it[salePrice] = prod.salePrice
                    it[minPrice] = prod.minPrice
                    it[maxPrice] = prod.maxPrice
                    it[stock] = prod.stock
                    it[barcode] = prod.barcode?.trim()?.takeIf { b -> b.isNotEmpty() }
                    it[timesScanned] = prod.timesScanned
                    it[totalUnitsTracked] = prod.totalUnitsTracked
                    it[lastSupplier] = prod.lastSupplier
                    it[notes] = prod.notes
                    it[categoryId] = resolvedCategoryId
                    it[lastSeenAt] = clientLastSeenAt
                    it[createdAt] = clientCreatedAt
                    it[updatedAt] = serverTime
                    it[deletedAt] = clientDeletedAt
                }
                if (clientDeletedAt != null) productsDeleted++ else productsCreated++
            } else {
                val targetId = existing[ProductsTable.id]
                if (targetId != clientId) {
                    productIdMap[clientId] = targetId
                }

                val serverUpdatedAt = existing[ProductsTable.updatedAt]
                if (clientUpdatedAt.toInstant().isBefore(serverUpdatedAt.toInstant())) {
                    conflicts += SyncConflict(
                        entity = "product",
                        clientId = clientId,
                        serverId = targetId,
                        reason = "SERVER_NEWER",
                        serverUpdatedAt = serverUpdatedAt.toString()
                    )
                    continue
                }

                val keyOwner = ProductsTable.selectAll()
                    .where { ProductsTable.nameKey eq nameKey }
                    .singleOrNull()
                if (keyOwner != null && keyOwner[ProductsTable.id] != targetId) {
                    conflicts += SyncConflict(
                        entity = "product",
                        clientId = clientId,
                        serverId = keyOwner[ProductsTable.id],
                        reason = "DUPLICATE_NAME_KEY",
                        serverUpdatedAt = keyOwner[ProductsTable.updatedAt].toString()
                    )
                    productIdMap[clientId] = keyOwner[ProductsTable.id]
                    continue
                }

                ProductsTable.update({ ProductsTable.id eq targetId }) {
                    it[name] = cleanName
                    it[ProductsTable.nameKey] = nameKey
                    it[aliases] = prod.aliases
                    it[defaultUnit] = prod.defaultUnit.trim().ifBlank { "unidad" }
                    it[lastPrice] = prod.lastPrice
                    it[costPrice] = prod.costPrice
                    it[salePrice] = prod.salePrice
                    it[minPrice] = prod.minPrice
                    it[maxPrice] = prod.maxPrice
                    it[stock] = prod.stock
                    it[barcode] = prod.barcode?.trim()?.takeIf { b -> b.isNotEmpty() }
                    it[timesScanned] = prod.timesScanned
                    it[totalUnitsTracked] = prod.totalUnitsTracked
                    it[lastSupplier] = prod.lastSupplier
                    it[notes] = prod.notes
                    it[categoryId] = resolvedCategoryId
                    it[lastSeenAt] = clientLastSeenAt
                    it[updatedAt] = serverTime
                    it[deletedAt] = clientDeletedAt
                }
                if (clientDeletedAt != null) productsDeleted++ else productsUpdated++
            }
        }

        // 3. Bajada de cambios (delta desde 'since', incluyendo borrados lógicos)
        val categoriesQuery = ProductCategoriesTable.selectAll()
        if (since != null) {
            categoriesQuery.andWhere { ProductCategoriesTable.updatedAt greater since }
        }
        val categoriesOut = categoriesQuery
            .orderBy(ProductCategoriesTable.updatedAt to SortOrder.ASC)
            .map(::toCategoryResponse)

        val productsQuery = ProductsTable.join(
            otherTable = ProductCategoriesTable,
            joinType = JoinType.LEFT,
            onColumn = ProductsTable.categoryId,
            otherColumn = ProductCategoriesTable.id
        ).selectAll()
        if (since != null) {
            productsQuery.andWhere { ProductsTable.updatedAt greater since }
        }
        val productsOut = productsQuery
            .orderBy(ProductsTable.updatedAt to SortOrder.ASC)
            .map(::toProductResponse)

        SyncPushPullResponse(
            serverTime = serverTime.toString(),
            since = since?.toString(),
            applied = SyncAppliedSummary(
                categoriesCreated = categoriesCreated,
                categoriesUpdated = categoriesUpdated,
                categoriesDeleted = categoriesDeleted,
                productsCreated = productsCreated,
                productsUpdated = productsUpdated,
                productsDeleted = productsDeleted
            ),
            conflicts = conflicts,
            categoryIdMap = categoryIdMap,
            productIdMap = productIdMap,
            categories = categoriesOut,
            products = productsOut
        )
    }

    private fun parseTimestamp(raw: String, field: String): OffsetDateTime =
        runCatching { OffsetDateTime.parse(raw) }
            .getOrElse { throw BadRequestException("Campo '$field' inválido; usa formato ISO-8601") }

    private fun toCategoryResponse(row: ResultRow) = CategoryResponse(
        id = row[ProductCategoriesTable.id],
        name = row[ProductCategoriesTable.name],
        createdAt = row[ProductCategoriesTable.createdAt].toString(),
        updatedAt = row[ProductCategoriesTable.updatedAt].toString(),
        deletedAt = row[ProductCategoriesTable.deletedAt]?.toString()
    )

    private fun toProductResponse(row: ResultRow): ProductResponse {
        val catDeletedAt = row.getOrNull(ProductCategoriesTable.deletedAt)
        val catName = if (catDeletedAt == null) row.getOrNull(ProductCategoriesTable.name) else null
        return ProductResponse(
            id = row[ProductsTable.id],
            name = row[ProductsTable.name],
            aliases = row[ProductsTable.aliases],
            defaultUnit = row[ProductsTable.defaultUnit],
            lastPrice = row[ProductsTable.lastPrice],
            costPrice = row[ProductsTable.costPrice],
            salePrice = row[ProductsTable.salePrice],
            minPrice = row[ProductsTable.minPrice],
            maxPrice = row[ProductsTable.maxPrice],
            timesScanned = row[ProductsTable.timesScanned],
            totalUnitsTracked = row[ProductsTable.totalUnitsTracked],
            lastSupplier = row[ProductsTable.lastSupplier],
            categoryId = row[ProductsTable.categoryId],
            category = catName,
            notes = row[ProductsTable.notes],
            stock = row[ProductsTable.stock],
            barcode = row[ProductsTable.barcode],
            lastSeenAt = row[ProductsTable.lastSeenAt].toString(),
            createdAt = row[ProductsTable.createdAt].toString(),
            updatedAt = row[ProductsTable.updatedAt].toString(),
            deletedAt = row[ProductsTable.deletedAt]?.toString()
        )
    }
}
