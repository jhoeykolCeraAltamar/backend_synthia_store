package com.catalogo.repository

import com.catalogo.config.DatabaseFactory.dbQuery
import com.catalogo.db.ProductCategoriesTable
import com.catalogo.db.ProductsTable
import com.catalogo.dto.CategoryRequest
import com.catalogo.dto.CategoryResponse
import com.catalogo.plugins.ConflictException
import com.catalogo.plugins.NotFoundException
import com.catalogo.util.TextNormalizer
import org.jetbrains.exposed.sql.ResultRow
import org.jetbrains.exposed.sql.SortOrder
import org.jetbrains.exposed.sql.SqlExpressionBuilder.eq
import org.jetbrains.exposed.sql.and
import org.jetbrains.exposed.sql.andWhere
import org.jetbrains.exposed.sql.selectAll
import org.jetbrains.exposed.sql.insert
import org.jetbrains.exposed.sql.update
import java.time.OffsetDateTime
import java.time.ZoneOffset


class CategoryRepository {

    suspend fun findAll(includeDeleted: Boolean = false): List<CategoryResponse> = dbQuery {
        val query = ProductCategoriesTable.selectAll()
        
        if (!includeDeleted) {
            query.andWhere { ProductCategoriesTable.deletedAt.isNull() }
        }
        query.orderBy(ProductCategoriesTable.name to SortOrder.ASC).map(::toResponse)
    }

    suspend fun findUpdatedSince(since: OffsetDateTime?): List<CategoryResponse> = dbQuery {
        val query = ProductCategoriesTable.selectAll()
        
        if (since != null) {
            query.andWhere { ProductCategoriesTable.updatedAt greater since }
        }
        query.orderBy(ProductCategoriesTable.updatedAt to SortOrder.ASC).map(::toResponse)
    }

    suspend fun create(request: CategoryRequest): CategoryResponse = dbQuery {
        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre de la categoría es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val duplicate = ProductCategoriesTable.selectAll()
            .where {
                (ProductCategoriesTable.nameKey eq nameKey) and ProductCategoriesTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (duplicate != null) {
            throw ConflictException("Ya existe una categoría equivalente: '${duplicate[ProductCategoriesTable.name]}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: "cat-${TextNormalizer.toSlugId(cleanName)}"
        val createdAt = request.createdAt?.let { OffsetDateTime.parse(it) } ?: now
        val updatedAt = request.updatedAt?.let { OffsetDateTime.parse(it) } ?: now

        ProductCategoriesTable.insert {
            it[ProductCategoriesTable.id] = id
            
            it[name] = cleanName
            it[ProductCategoriesTable.nameKey] = nameKey
            it[ProductCategoriesTable.createdAt] = createdAt
            it[ProductCategoriesTable.updatedAt] = updatedAt
            it[deletedAt] = null
        }

        ProductCategoriesTable.selectAll()
            .where { ProductCategoriesTable.id eq id }
            .single()
            .let(::toResponse)
    }

    /**
     * Renombrar categoría: actualiza únicamente product_categories.name y name_key.
     * Los productos vinculados reflejan el nuevo nombre automáticamente via LEFT JOIN.
     */
    suspend fun update(id: String, request: CategoryRequest): CategoryResponse = dbQuery {
        val existing = ProductCategoriesTable.selectAll()
            .where { (ProductCategoriesTable.id eq id) }
            .singleOrNull() ?: throw NotFoundException("Categoría '$id' no encontrada")

        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre de la categoría es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = ProductCategoriesTable.selectAll()
            .where {
                (ProductCategoriesTable.nameKey eq nameKey) and
                    (ProductCategoriesTable.id neq id) and
                    ProductCategoriesTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (conflict != null) {
            throw ConflictException("Ya existe otra categoría con el nombre '${conflict[ProductCategoriesTable.name]}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        ProductCategoriesTable.update({ ProductCategoriesTable.id eq id }) {
            it[name] = cleanName
            it[ProductCategoriesTable.nameKey] = nameKey
            it[updatedAt] = now
            it[deletedAt] = null
        }

        ProductCategoriesTable.selectAll()
            .where { ProductCategoriesTable.id eq existing[ProductCategoriesTable.id] }
            .single()
            .let(::toResponse)
    }

    /**
     * Soft delete para sincronización offline-first:
     * marca deleted_at en la categoría y deja category_id = NULL en los productos asociados
     * dentro de la misma transacción.
     */
    suspend fun softDelete(id: String): CategoryResponse = dbQuery {
        ProductCategoriesTable.selectAll()
            .where { (ProductCategoriesTable.id eq id) }
            .singleOrNull() ?: throw NotFoundException("Categoría '$id' no encontrada")

        val now = OffsetDateTime.now(ZoneOffset.UTC)

        ProductsTable.update({
            (ProductsTable.categoryId eq id)
        }) {
            it[categoryId] = null
            it[updatedAt] = now
        }

        ProductCategoriesTable.update({ ProductCategoriesTable.id eq id }) {
            it[deletedAt] = now
            it[updatedAt] = now
        }

        ProductCategoriesTable.selectAll()
            .where { ProductCategoriesTable.id eq id }
            .single()
            .let(::toResponse)
    }

    private fun toResponse(row: ResultRow) = CategoryResponse(
        id = row[ProductCategoriesTable.id],
        
        name = row[ProductCategoriesTable.name],
        createdAt = row[ProductCategoriesTable.createdAt].toString(),
        updatedAt = row[ProductCategoriesTable.updatedAt].toString(),
        deletedAt = row[ProductCategoriesTable.deletedAt]?.toString()
    )
}
