package com.catalogo.service

import com.catalogo.dto.CategoryRequest
import com.catalogo.dto.CategoryResponse
import com.catalogo.dto.ProductRequest
import com.catalogo.dto.ProductResponse
import com.catalogo.dto.SyncResponse
import com.catalogo.entity.ProductCategoryEntity
import com.catalogo.entity.ProductEntity
import com.catalogo.exception.ConflictException
import com.catalogo.exception.NotFoundException
import com.catalogo.repository.ProductCategoryRepository
import com.catalogo.repository.ProductRepository
import com.catalogo.util.TextNormalizer
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.OffsetDateTime
import java.time.ZoneOffset


@Service
class CatalogService(
    private val categoryRepo: ProductCategoryRepository,
    private val productRepo: ProductRepository
) {

    @Transactional(readOnly = true)
    fun listCategories(includeDeleted: Boolean): List<CategoryResponse> {
        val entities = if (includeDeleted) categoryRepo.findAll() else categoryRepo.findAllByDeletedAtIsNullOrderByNameAsc()
        return entities.map { it.toResponse() }
    }

    @Transactional
    fun createCategory(request: CategoryRequest): CategoryResponse {
        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val existing = categoryRepo.findByNameKeyAndDeletedAtIsNull(nameKey)
        if (existing != null) {
            throw ConflictException("Ya existe una categoría equivalente: '${existing.name}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val entity = ProductCategoryEntity(
            id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: "cat-${TextNormalizer.toSlugId(cleanName)}",
            
            name = cleanName,
            nameKey = nameKey,
            createdAt = request.createdAt ?: now,
            updatedAt = request.updatedAt ?: now
        )
        return categoryRepo.save(entity).toResponse()
    }

    @Transactional
    fun updateCategory(id: String, request: CategoryRequest): CategoryResponse {
        val entity = categoryRepo.findById(id).orElse(null) ?: throw NotFoundException("Categoría '$id' no encontrada")

        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = categoryRepo.findByNameKeyAndDeletedAtIsNull(nameKey)
        if (conflict != null && conflict.id != id) {
            throw ConflictException("Ya existe otra categoría con el nombre '${conflict.name}'")
        }

        entity.name = cleanName
        entity.nameKey = nameKey
        entity.updatedAt = OffsetDateTime.now(ZoneOffset.UTC)
        entity.deletedAt = null
        return categoryRepo.save(entity).toResponse()
    }

    @Transactional
    fun deleteCategory(id: String): CategoryResponse {
        val entity = categoryRepo.findById(id).orElse(null) ?: throw NotFoundException("Categoría '$id' no encontrada")

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        // Deja category_id = NULL en los productos vinculados para evitar recreación offline
        productRepo.detachCategory(id, now)

        entity.deletedAt = now
        entity.updatedAt = now
        return categoryRepo.save(entity).toResponse()
    }

    @Transactional(readOnly = true)
    fun listProducts(
        
        search: String?,
        barcode: String?,
        categoryId: String?,
        includeDeleted: Boolean
    ): List<ProductResponse> {
        val normalizedSearch = search?.takeIf { it.isNotBlank() }?.let(TextNormalizer::toNameKey)
        return productRepo
            .searchWithCategory(normalizedSearch, barcode?.trim()?.takeIf { it.isNotEmpty() }, categoryId?.trim()?.takeIf { it.isNotEmpty() }, includeDeleted)
            .map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun getProduct(id: String): ProductResponse =
        productRepo.findByIdWithCategory(id)?.toResponse()
            ?: throw NotFoundException("Producto '$id' no encontrado")

    @Transactional
    fun createProduct(request: ProductRequest): ProductResponse {
        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val duplicate = productRepo.findByNameKeyAndDeletedAtIsNull(nameKey)
        if (duplicate != null) {
            throw ConflictException("Ya existe un producto equivalente: '${duplicate.name}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val category = resolveCategory(request.categoryId)

        val entity = ProductEntity(
            id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: TextNormalizer.toSlugId(cleanName),
            
            name = cleanName,
            nameKey = nameKey,
            aliases = request.aliases.toMutableList(),
            defaultUnit = request.defaultUnit.trim().ifBlank { "unidad" },
            lastPrice = request.lastPrice,
            costPrice = request.costPrice,
            salePrice = request.salePrice,
            minPrice = request.minPrice,
            maxPrice = request.maxPrice,
            stock = request.stock,
            barcode = request.barcode?.trim()?.takeIf { it.isNotEmpty() },
            timesScanned = request.timesScanned,
            totalUnitsTracked = request.totalUnitsTracked,
            lastSupplier = request.lastSupplier,
            notes = request.notes,
            category = category,
            lastSeenAt = request.lastSeenAt ?: now,
            createdAt = request.createdAt ?: now,
            updatedAt = request.updatedAt ?: now
        )
        return productRepo.save(entity).toResponse()
    }

    @Transactional
    fun updateProduct(id: String, request: ProductRequest): ProductResponse {
        val entity = productRepo.findByIdWithCategory(id)
            ?: throw NotFoundException("Producto '$id' no encontrado")

        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = productRepo.findByNameKeyAndDeletedAtIsNull(nameKey)
        if (conflict != null && conflict.id != id) {
            throw ConflictException("Ya existe otro producto con el nombre '${conflict.name}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        entity.apply {
            name = cleanName
            this.nameKey = nameKey
            aliases = request.aliases.toMutableList()
            defaultUnit = request.defaultUnit.trim().ifBlank { "unidad" }
            lastPrice = request.lastPrice
            costPrice = request.costPrice
            salePrice = request.salePrice
            minPrice = request.minPrice
            maxPrice = request.maxPrice
            stock = request.stock
            barcode = request.barcode?.trim()?.takeIf { it.isNotEmpty() }
            timesScanned = request.timesScanned
            totalUnitsTracked = request.totalUnitsTracked
            lastSupplier = request.lastSupplier
            notes = request.notes
            category = resolveCategory(request.categoryId)
            lastSeenAt = request.lastSeenAt ?: now
            updatedAt = now
            deletedAt = null
        }
        return productRepo.save(entity).toResponse()
    }

    @Transactional
    fun deleteProduct(id: String): ProductResponse {
        val entity = productRepo.findByIdWithCategory(id)
            ?: throw NotFoundException("Producto '$id' no encontrado")

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        entity.deletedAt = now
        entity.updatedAt = now
        return productRepo.save(entity).toResponse()
    }

    @Transactional(readOnly = true)
    fun sync(since: OffsetDateTime?): SyncResponse {
        val categories = if (since == null) categoryRepo.findAllByOrderByUpdatedAtAsc() else categoryRepo.findByUpdatedAtAfterOrderByUpdatedAtAsc(since)
        val products = productRepo.findUpdatedSinceWithCategory(since)
        return SyncResponse(
            serverTime = OffsetDateTime.now(ZoneOffset.UTC),
            since = since,
            categories = categories.map { it.toResponse() },
            products = products.map { it.toResponse() }
        )
    }

    private fun resolveCategory(categoryId: String?): ProductCategoryEntity? {
        val cleanId = categoryId?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val category = categoryRepo.findById(cleanId).orElse(null)
        return category?.takeIf { it.deletedAt == null }
    }

    private fun ProductCategoryEntity.toResponse() = CategoryResponse(
        id = id,
        
        name = name,
        createdAt = createdAt,
        updatedAt = updatedAt,
        deletedAt = deletedAt
    )

    private fun ProductEntity.toResponse() = ProductResponse(
        id = id,
        
        name = name,
        aliases = aliases.toList(),
        defaultUnit = defaultUnit,
        lastPrice = lastPrice,
        costPrice = costPrice,
        salePrice = salePrice,
        minPrice = minPrice,
        maxPrice = maxPrice,
        timesScanned = timesScanned,
        totalUnitsTracked = totalUnitsTracked,
        lastSupplier = lastSupplier,
        categoryId = category?.id,
        category = category?.takeIf { it.deletedAt == null }?.name,
        notes = notes,
        stock = stock,
        barcode = barcode,
        lastSeenAt = lastSeenAt,
        createdAt = createdAt,
        updatedAt = updatedAt,
        deletedAt = deletedAt
    )
}
