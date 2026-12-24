package com.catalogo.repository

import com.catalogo.config.DatabaseFactory.dbQuery
import com.catalogo.db.ProductCategoriesTable
import com.catalogo.db.ProductsTable
import com.catalogo.dto.ProductRequest
import com.catalogo.dto.ProductResponse
import com.catalogo.plugins.ConflictException
import com.catalogo.plugins.NotFoundException
import com.catalogo.util.TextNormalizer
import org.jetbrains.exposed.sql.JoinType
import org.jetbrains.exposed.sql.ResultRow
import org.jetbrains.exposed.sql.SortOrder
import org.jetbrains.exposed.sql.and
import org.jetbrains.exposed.sql.andWhere
import org.jetbrains.exposed.sql.insert
import org.jetbrains.exposed.sql.selectAll
import org.jetbrains.exposed.sql.update
import java.time.OffsetDateTime
import java.time.ZoneOffset


class ProductRepository {

    private fun joinedQuery() = ProductsTable.join(
        otherTable = ProductCategoriesTable,
        joinType = JoinType.LEFT,
        onColumn = ProductsTable.categoryId,
        otherColumn = ProductCategoriesTable.id
    ).selectAll()

    suspend fun findAll(
        
        search: String? = null,
        barcode: String? = null,
        categoryId: String? = null,
        includeDeleted: Boolean = false
    ): List<ProductResponse> = dbQuery {
        val query = joinedQuery()
        
        if (!includeDeleted) {
            query.andWhere { ProductsTable.deletedAt.isNull() }
        }
        if (!search.isNullOrBlank()) {
            val pattern = "%${TextNormalizer.toNameKey(search)}%"
            query.andWhere { ProductsTable.nameKey like pattern }
        }
        if (!barcode.isNullOrBlank()) {
            query.andWhere { ProductsTable.barcode eq barcode.trim() }
        }
        if (!categoryId.isNullOrBlank()) {
            query.andWhere { ProductsTable.categoryId eq categoryId.trim() }
        }
        query.orderBy(ProductsTable.name to SortOrder.ASC).map(::toResponse)
    }

    suspend fun findById(id: String): ProductResponse? = dbQuery {
        joinedQuery()
            .andWhere { (ProductsTable.id eq id) }
            .singleOrNull()
            ?.let(::toResponse)
    }

    suspend fun findUpdatedSince(since: OffsetDateTime?): List<ProductResponse> = dbQuery {
        val query = joinedQuery()
        
        if (since != null) {
            query.andWhere { ProductsTable.updatedAt greater since }
        }
        query.orderBy(ProductsTable.updatedAt to SortOrder.ASC).map(::toResponse)
    }

    suspend fun create(request: ProductRequest): ProductResponse = dbQuery {
        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre del producto es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val duplicate = ProductsTable.selectAll()
            .where {
                (ProductsTable.nameKey eq nameKey) and ProductsTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (duplicate != null) {
            throw ConflictException("Ya existe un producto equivalente: '${duplicate[ProductsTable.name]}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: TextNormalizer.toSlugId(cleanName)

        ProductsTable.insert {
            it[ProductsTable.id] = id
            
            it[name] = cleanName
            it[ProductsTable.nameKey] = nameKey
            it[aliases] = request.aliases
            it[defaultUnit] = request.defaultUnit.trim().ifBlank { "unidad" }
            it[lastPrice] = request.lastPrice
            it[costPrice] = request.costPrice
            it[salePrice] = request.salePrice
            it[minPrice] = request.minPrice
            it[maxPrice] = request.maxPrice
            it[stock] = request.stock
            it[barcode] = request.barcode?.trim()?.takeIf { b -> b.isNotEmpty() }
            it[timesScanned] = request.timesScanned
            it[totalUnitsTracked] = request.totalUnitsTracked
            it[lastSupplier] = request.lastSupplier
            it[notes] = request.notes
            it[categoryId] = request.categoryId?.trim()?.takeIf { c -> c.isNotEmpty() }
            it[lastSeenAt] = request.lastSeenAt?.let(OffsetDateTime::parse) ?: now
            it[createdAt] = request.createdAt?.let(OffsetDateTime::parse) ?: now
            it[updatedAt] = request.updatedAt?.let(OffsetDateTime::parse) ?: now
            it[deletedAt] = null
        }

        joinedQuery().andWhere { ProductsTable.id eq id }.single().let(::toResponse)
    }

    suspend fun update(id: String, request: ProductRequest): ProductResponse = dbQuery {
        ProductsTable.selectAll()
            .where { (ProductsTable.id eq id) }
            .singleOrNull() ?: throw NotFoundException("Producto '$id' no encontrado")

        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre del producto es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = ProductsTable.selectAll()
            .where {
                (ProductsTable.nameKey eq nameKey) and
                    (ProductsTable.id neq id) and
                    ProductsTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (conflict != null) {
            throw ConflictException("Ya existe otro producto con el nombre '${conflict[ProductsTable.name]}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        ProductsTable.update({ ProductsTable.id eq id }) {
            it[name] = cleanName
            it[ProductsTable.nameKey] = nameKey
            it[aliases] = request.aliases
            it[defaultUnit] = request.defaultUnit.trim().ifBlank { "unidad" }
            it[lastPrice] = request.lastPrice
            it[costPrice] = request.costPrice
            it[salePrice] = request.salePrice
            it[minPrice] = request.minPrice
            it[maxPrice] = request.maxPrice
            it[stock] = request.stock
            it[barcode] = request.barcode?.trim()?.takeIf { b -> b.isNotEmpty() }
            it[timesScanned] = request.timesScanned
            it[totalUnitsTracked] = request.totalUnitsTracked
            it[lastSupplier] = request.lastSupplier
            it[notes] = request.notes
            it[categoryId] = request.categoryId?.trim()?.takeIf { c -> c.isNotEmpty() }
            it[lastSeenAt] = request.lastSeenAt?.let(OffsetDateTime::parse) ?: now
            it[updatedAt] = now
            it[deletedAt] = null
        }

        joinedQuery().andWhere { ProductsTable.id eq id }.single().let(::toResponse)
    }

    suspend fun softDelete(id: String): ProductResponse = dbQuery {
        ProductsTable.selectAll()
            .where { (ProductsTable.id eq id) }
            .singleOrNull() ?: throw NotFoundException("Producto '$id' no encontrado")

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        ProductsTable.update({ ProductsTable.id eq id }) {
            it[deletedAt] = now
            it[updatedAt] = now
        }

        joinedQuery().andWhere { ProductsTable.id eq id }.single().let(::toResponse)
    }

    private fun toResponse(row: ResultRow): ProductResponse {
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
