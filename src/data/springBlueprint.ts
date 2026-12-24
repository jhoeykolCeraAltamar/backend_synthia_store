import type { ProjectFile } from '../types/blueprint';
import { buildInitSql, DOCKER_COMPOSE_YML, ENV_EXAMPLE, SEED_SQL } from './sqlTemplates';

export function buildSpringProject(multiTenant: boolean): ProjectFile[] {
  const settingsGradle = `rootProject.name = "catalogo-spring-backend"
`;

  const buildGradle = `import org.jetbrains.kotlin.gradle.tasks.KotlinCompile

plugins {
    id("org.springframework.boot") version "3.4.1"
    id("io.spring.dependency-management") version "1.1.7"
    kotlin("jvm") version "2.1.0"
    kotlin("plugin.spring") version "2.1.0"
    kotlin("plugin.jpa") version "2.1.0"
}

group = "com.catalogo"
version = "1.0.0"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin")
    implementation("org.jetbrains.kotlin:kotlin-reflect")

    // PostgreSQL + Flyway
    runtimeOnly("org.postgresql:postgresql")
    implementation("org.flywaydb:flyway-core")
    implementation("org.flywaydb:flyway-database-postgresql")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
}

tasks.withType<KotlinCompile> {
    compilerOptions {
        freeCompilerArgs.add("-Xjsr305=strict")
    }
}
`;

  const applicationYml = `server:
  port: \${PORT:8080}

spring:
  application:
    name: catalogo-spring-backend

  datasource:
    url: \${DB_URL:jdbc:postgresql://localhost:5432/catalogo}
    username: \${DB_USER:catalogo_user}
    password: \${DB_PASSWORD:catalogo_secret}
    driver-class-name: org.postgresql.Driver
    hikari:
      maximum-pool-size: \${DB_POOL_SIZE:10}
      minimum-idle: 2

  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate   # Flyway gestiona el esquema real en PostgreSQL
    properties:
      hibernate:
        format_sql: true
        jdbc:
          time_zone: UTC

  flyway:
    enabled: true
    locations: classpath:db/migration
    baseline-on-migrate: true

  jackson:
    serialization:
      write-dates-as-timestamps: false
`;

  const mainApp = `package com.catalogo

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class CatalogoApplication

fun main(args: Array<String>) {
    runApplication<CatalogoApplication>(*args)
}
`;

  const textNormalizer = `package com.catalogo.util

import java.text.Normalizer
import java.util.Locale
import java.util.UUID

object TextNormalizer {
    private val diacriticsRegex = Regex("\\\\p{InCombiningDiacriticalMarks}+")
    private val multiSpaceRegex = Regex("\\\\s+")
    private val nonSlugRegex = Regex("[^a-z0-9]+")

    fun toNameKey(input: String): String {
        val decomposed = Normalizer.normalize(input.trim(), Normalizer.Form.NFD)
        val withoutAccents = diacriticsRegex.replace(decomposed, "")
        return multiSpaceRegex.replace(withoutAccents.lowercase(Locale.ROOT), " ").trim()
    }

    fun toSlugId(input: String): String {
        val key = toNameKey(input)
        return nonSlugRegex.replace(key, "-").trim('-').ifBlank { UUID.randomUUID().toString() }
    }
}
`;

  const categoryEntity = `package com.catalogo.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.OffsetDateTime
import java.time.ZoneOffset
${multiTenant ? 'import java.util.UUID' : ''}

@Entity
@Table(name = "product_categories")
class ProductCategoryEntity(
    @Id
    @Column(name = "id", length = 120, nullable = false)
    var id: String,

    ${
      multiTenant
        ? `@Column(name = "store_id", nullable = false)
    var storeId: UUID,`
        : ''
    }

    @Column(name = "name", length = 120, nullable = false)
    var name: String,

    @Column(name = "name_key", length = 120, nullable = false${multiTenant ? '' : ', unique = true'})
    var nameKey: String,

    @Column(name = "created_at", nullable = false)
    var createdAt: OffsetDateTime = OffsetDateTime.now(ZoneOffset.UTC),

    @Column(name = "updated_at", nullable = false)
    var updatedAt: OffsetDateTime = OffsetDateTime.now(ZoneOffset.UTC),

    @Column(name = "deleted_at")
    var deletedAt: OffsetDateTime? = null
)
`;

  const productEntity = `package com.catalogo.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.FetchType
import jakarta.persistence.Id
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes
import java.math.BigDecimal
import java.time.OffsetDateTime
import java.time.ZoneOffset
${multiTenant ? 'import java.util.UUID' : ''}

@Entity
@Table(name = "products")
class ProductEntity(
    @Id
    @Column(name = "id", length = 120, nullable = false)
    var id: String,

    ${
      multiTenant
        ? `@Column(name = "store_id", nullable = false)
    var storeId: UUID,`
        : ''
    }

    @Column(name = "name", length = 200, nullable = false)
    var name: String,

    @Column(name = "name_key", length = 200, nullable = false${multiTenant ? '' : ', unique = true'})
    var nameKey: String,

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "aliases", columnDefinition = "text[]", nullable = false)
    var aliases: MutableList<String> = mutableListOf(),

    @Column(name = "default_unit", length = 40, nullable = false)
    var defaultUnit: String = "unidad",

    // Precios en BigDecimal mapeados a NUMERIC(14,2) para evitar redondeos de FLOAT
    @Column(name = "last_price", precision = 14, scale = 2, nullable = false)
    var lastPrice: BigDecimal = BigDecimal.ZERO,

    @Column(name = "cost_price", precision = 14, scale = 2)
    var costPrice: BigDecimal? = null,

    @Column(name = "sale_price", precision = 14, scale = 2)
    var salePrice: BigDecimal? = null,

    @Column(name = "min_price", precision = 14, scale = 2)
    var minPrice: BigDecimal? = null,

    @Column(name = "max_price", precision = 14, scale = 2)
    var maxPrice: BigDecimal? = null,

    @Column(name = "stock")
    var stock: Int? = null,

    @Column(name = "barcode", length = 80)
    var barcode: String? = null,

    @Column(name = "times_scanned", nullable = false)
    var timesScanned: Int = 1,

    @Column(name = "total_units_tracked", nullable = false)
    var totalUnitsTracked: Int = 1,

    @Column(name = "last_supplier", length = 160)
    var lastSupplier: String? = null,

    @Column(name = "notes", columnDefinition = "text")
    var notes: String? = null,

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    var category: ProductCategoryEntity? = null,

    @Column(name = "last_seen_at", nullable = false)
    var lastSeenAt: OffsetDateTime = OffsetDateTime.now(ZoneOffset.UTC),

    @Column(name = "created_at", nullable = false)
    var createdAt: OffsetDateTime = OffsetDateTime.now(ZoneOffset.UTC),

    @Column(name = "updated_at", nullable = false)
    var updatedAt: OffsetDateTime = OffsetDateTime.now(ZoneOffset.UTC),

    @Column(name = "deleted_at")
    var deletedAt: OffsetDateTime? = null
)
`;

  const dtos = `package com.catalogo.dto

import jakarta.validation.constraints.NotBlank
import java.math.BigDecimal
import java.time.OffsetDateTime

data class CategoryRequest(
    val id: String? = null,
    @field:NotBlank(message = "El nombre de la categoría es obligatorio")
    val name: String,
    val createdAt: OffsetDateTime? = null,
    val updatedAt: OffsetDateTime? = null
)

data class CategoryResponse(
    val id: String,
    ${multiTenant ? 'val storeId: String,' : ''}
    val name: String,
    val createdAt: OffsetDateTime,
    val updatedAt: OffsetDateTime,
    val deletedAt: OffsetDateTime? = null
)

data class ProductRequest(
    val id: String? = null,
    @field:NotBlank(message = "El nombre del producto es obligatorio")
    val name: String,
    val aliases: List<String> = emptyList(),
    val defaultUnit: String = "unidad",
    val lastPrice: BigDecimal = BigDecimal.ZERO,
    val costPrice: BigDecimal? = null,
    val salePrice: BigDecimal? = null,
    val minPrice: BigDecimal? = null,
    val maxPrice: BigDecimal? = null,
    val timesScanned: Int = 1,
    val totalUnitsTracked: Int = 1,
    val lastSupplier: String? = null,
    val categoryId: String? = null,
    val notes: String? = null,
    val stock: Int? = null,
    val barcode: String? = null,
    val lastSeenAt: OffsetDateTime? = null,
    val createdAt: OffsetDateTime? = null,
    val updatedAt: OffsetDateTime? = null
)

data class ProductResponse(
    val id: String,
    ${multiTenant ? 'val storeId: String,' : ''}
    val name: String,
    val aliases: List<String>,
    val defaultUnit: String,
    val lastPrice: BigDecimal,
    val costPrice: BigDecimal?,
    val salePrice: BigDecimal?,
    val minPrice: BigDecimal?,
    val maxPrice: BigDecimal?,
    val timesScanned: Int,
    val totalUnitsTracked: Int,
    val lastSupplier: String?,
    val categoryId: String?,
    val category: String?,
    val notes: String?,
    val stock: Int?,
    val barcode: String?,
    val lastSeenAt: OffsetDateTime,
    val createdAt: OffsetDateTime,
    val updatedAt: OffsetDateTime,
    val deletedAt: OffsetDateTime? = null
)

data class SyncResponse(
    val serverTime: OffsetDateTime,
    val since: OffsetDateTime?,
    val categories: List<CategoryResponse>,
    val products: List<ProductResponse>
)

data class ErrorResponse(
    val code: String,
    val message: String
)
`;

  const repositories = `package com.catalogo.repository

import com.catalogo.entity.ProductCategoryEntity
import com.catalogo.entity.ProductEntity
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param
import java.time.OffsetDateTime
${multiTenant ? 'import java.util.UUID' : ''}

interface ProductCategoryRepository : JpaRepository<ProductCategoryEntity, String> {
    ${
      multiTenant
        ? `fun findAllByStoreIdAndDeletedAtIsNullOrderByNameAsc(storeId: UUID): List<ProductCategoryEntity>
    fun findAllByStoreIdOrderByNameAsc(storeId: UUID): List<ProductCategoryEntity>
    fun findByIdAndStoreId(id: String, storeId: UUID): ProductCategoryEntity?
    fun findByStoreIdAndNameKeyAndDeletedAtIsNull(storeId: UUID, nameKey: String): ProductCategoryEntity?
    fun findByStoreIdAndUpdatedAtAfterOrderByUpdatedAtAsc(storeId: UUID, since: OffsetDateTime): List<ProductCategoryEntity>
    fun findByStoreIdOrderByUpdatedAtAsc(storeId: UUID): List<ProductCategoryEntity>`
        : `fun findAllByDeletedAtIsNullOrderByNameAsc(): List<ProductCategoryEntity>
    fun findByNameKeyAndDeletedAtIsNull(nameKey: String): ProductCategoryEntity?
    fun findByUpdatedAtAfterOrderByUpdatedAtAsc(since: OffsetDateTime): List<ProductCategoryEntity>
    fun findAllByOrderByUpdatedAtAsc(): List<ProductCategoryEntity>`
    }
}

interface ProductRepository : JpaRepository<ProductEntity, String> {

    @Query("""
        SELECT p FROM ProductEntity p
        LEFT JOIN FETCH p.category c
        WHERE ${multiTenant ? 'p.storeId = :storeId AND ' : ''}(:includeDeleted = true OR p.deletedAt IS NULL)
          AND (:search IS NULL OR p.nameKey LIKE CONCAT('%', :search, '%'))
          AND (:barcode IS NULL OR p.barcode = :barcode)
          AND (:categoryId IS NULL OR c.id = :categoryId)
        ORDER BY p.name ASC
    """)
    fun searchWithCategory(
        ${multiTenant ? '@Param("storeId") storeId: UUID,' : ''}
        @Param("search") search: String?,
        @Param("barcode") barcode: String?,
        @Param("categoryId") categoryId: String?,
        @Param("includeDeleted") includeDeleted: Boolean
    ): List<ProductEntity>

    @Query("""
        SELECT p FROM ProductEntity p
        LEFT JOIN FETCH p.category
        WHERE ${multiTenant ? 'p.storeId = :storeId AND ' : ''}p.id = :id
    """)
    fun findByIdWithCategory(${multiTenant ? '@Param("storeId") storeId: UUID, ' : ''}@Param("id") id: String): ProductEntity?

    @Query("""
        SELECT p FROM ProductEntity p
        LEFT JOIN FETCH p.category
        WHERE ${multiTenant ? 'p.storeId = :storeId AND ' : ''}(:since IS NULL OR p.updatedAt > :since)
        ORDER BY p.updatedAt ASC
    """)
    fun findUpdatedSinceWithCategory(
        ${multiTenant ? '@Param("storeId") storeId: UUID,' : ''}
        @Param("since") since: OffsetDateTime?
    ): List<ProductEntity>

    ${
      multiTenant
        ? 'fun findByStoreIdAndNameKeyAndDeletedAtIsNull(storeId: UUID, nameKey: String): ProductEntity?'
        : 'fun findByNameKeyAndDeletedAtIsNull(nameKey: String): ProductEntity?'
    }

    @Modifying
    @Query("""
        UPDATE ProductEntity p
        SET p.category = NULL, p.updatedAt = :now
        WHERE ${multiTenant ? 'p.storeId = :storeId AND ' : ''}p.category.id = :categoryId
    """)
    fun detachCategory(
        ${multiTenant ? '@Param("storeId") storeId: UUID,' : ''}
        @Param("categoryId") categoryId: String,
        @Param("now") now: OffsetDateTime
    ): Int
}
`;

  const service = `package com.catalogo.service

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
${multiTenant ? 'import java.util.UUID' : ''}

@Service
class CatalogService(
    private val categoryRepo: ProductCategoryRepository,
    private val productRepo: ProductRepository
) {

    @Transactional(readOnly = true)
    fun listCategories(${multiTenant ? 'storeId: UUID, ' : ''}includeDeleted: Boolean): List<CategoryResponse> {
        val entities = ${
          multiTenant
            ? 'if (includeDeleted) categoryRepo.findAllByStoreIdOrderByNameAsc(storeId) else categoryRepo.findAllByStoreIdAndDeletedAtIsNullOrderByNameAsc(storeId)'
            : 'if (includeDeleted) categoryRepo.findAll() else categoryRepo.findAllByDeletedAtIsNullOrderByNameAsc()'
        }
        return entities.map { it.toResponse() }
    }

    @Transactional
    fun createCategory(${multiTenant ? 'storeId: UUID, ' : ''}request: CategoryRequest): CategoryResponse {
        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val existing = ${
          multiTenant
            ? 'categoryRepo.findByStoreIdAndNameKeyAndDeletedAtIsNull(storeId, nameKey)'
            : 'categoryRepo.findByNameKeyAndDeletedAtIsNull(nameKey)'
        }
        if (existing != null) {
            throw ConflictException("Ya existe una categoría equivalente: '\${existing.name}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val entity = ProductCategoryEntity(
            id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: "cat-\${TextNormalizer.toSlugId(cleanName)}",
            ${multiTenant ? 'storeId = storeId,' : ''}
            name = cleanName,
            nameKey = nameKey,
            createdAt = request.createdAt ?: now,
            updatedAt = request.updatedAt ?: now
        )
        return categoryRepo.save(entity).toResponse()
    }

    @Transactional
    fun updateCategory(id: String, ${multiTenant ? 'storeId: UUID, ' : ''}request: CategoryRequest): CategoryResponse {
        val entity = ${
          multiTenant
            ? 'categoryRepo.findByIdAndStoreId(id, storeId)'
            : 'categoryRepo.findById(id).orElse(null)'
        } ?: throw NotFoundException("Categoría '$id' no encontrada")

        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = ${
          multiTenant
            ? 'categoryRepo.findByStoreIdAndNameKeyAndDeletedAtIsNull(storeId, nameKey)'
            : 'categoryRepo.findByNameKeyAndDeletedAtIsNull(nameKey)'
        }
        if (conflict != null && conflict.id != id) {
            throw ConflictException("Ya existe otra categoría con el nombre '\${conflict.name}'")
        }

        entity.name = cleanName
        entity.nameKey = nameKey
        entity.updatedAt = OffsetDateTime.now(ZoneOffset.UTC)
        entity.deletedAt = null
        return categoryRepo.save(entity).toResponse()
    }

    @Transactional
    fun deleteCategory(id: String${multiTenant ? ', storeId: UUID' : ''}): CategoryResponse {
        val entity = ${
          multiTenant
            ? 'categoryRepo.findByIdAndStoreId(id, storeId)'
            : 'categoryRepo.findById(id).orElse(null)'
        } ?: throw NotFoundException("Categoría '$id' no encontrada")

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        // Deja category_id = NULL en los productos vinculados para evitar recreación offline
        productRepo.detachCategory(${multiTenant ? 'storeId, ' : ''}id, now)

        entity.deletedAt = now
        entity.updatedAt = now
        return categoryRepo.save(entity).toResponse()
    }

    @Transactional(readOnly = true)
    fun listProducts(
        ${multiTenant ? 'storeId: UUID,' : ''}
        search: String?,
        barcode: String?,
        categoryId: String?,
        includeDeleted: Boolean
    ): List<ProductResponse> {
        val normalizedSearch = search?.takeIf { it.isNotBlank() }?.let(TextNormalizer::toNameKey)
        return productRepo
            .searchWithCategory(${multiTenant ? 'storeId, ' : ''}normalizedSearch, barcode?.trim()?.takeIf { it.isNotEmpty() }, categoryId?.trim()?.takeIf { it.isNotEmpty() }, includeDeleted)
            .map { it.toResponse() }
    }

    @Transactional(readOnly = true)
    fun getProduct(id: String${multiTenant ? ', storeId: UUID' : ''}): ProductResponse =
        productRepo.findByIdWithCategory(${multiTenant ? 'storeId, ' : ''}id)?.toResponse()
            ?: throw NotFoundException("Producto '$id' no encontrado")

    @Transactional
    fun createProduct(${multiTenant ? 'storeId: UUID, ' : ''}request: ProductRequest): ProductResponse {
        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val duplicate = ${
          multiTenant
            ? 'productRepo.findByStoreIdAndNameKeyAndDeletedAtIsNull(storeId, nameKey)'
            : 'productRepo.findByNameKeyAndDeletedAtIsNull(nameKey)'
        }
        if (duplicate != null) {
            throw ConflictException("Ya existe un producto equivalente: '\${duplicate.name}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val category = resolveCategory(request.categoryId${multiTenant ? ', storeId' : ''})

        val entity = ProductEntity(
            id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: TextNormalizer.toSlugId(cleanName),
            ${multiTenant ? 'storeId = storeId,' : ''}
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
    fun updateProduct(id: String, ${multiTenant ? 'storeId: UUID, ' : ''}request: ProductRequest): ProductResponse {
        val entity = productRepo.findByIdWithCategory(${multiTenant ? 'storeId, ' : ''}id)
            ?: throw NotFoundException("Producto '$id' no encontrado")

        val cleanName = request.name.trim()
        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = ${
          multiTenant
            ? 'productRepo.findByStoreIdAndNameKeyAndDeletedAtIsNull(storeId, nameKey)'
            : 'productRepo.findByNameKeyAndDeletedAtIsNull(nameKey)'
        }
        if (conflict != null && conflict.id != id) {
            throw ConflictException("Ya existe otro producto con el nombre '\${conflict.name}'")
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
            category = resolveCategory(request.categoryId${multiTenant ? ', storeId' : ''})
            lastSeenAt = request.lastSeenAt ?: now
            updatedAt = now
            deletedAt = null
        }
        return productRepo.save(entity).toResponse()
    }

    @Transactional
    fun deleteProduct(id: String${multiTenant ? ', storeId: UUID' : ''}): ProductResponse {
        val entity = productRepo.findByIdWithCategory(${multiTenant ? 'storeId, ' : ''}id)
            ?: throw NotFoundException("Producto '$id' no encontrado")

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        entity.deletedAt = now
        entity.updatedAt = now
        return productRepo.save(entity).toResponse()
    }

    @Transactional(readOnly = true)
    fun sync(${multiTenant ? 'storeId: UUID, ' : ''}since: OffsetDateTime?): SyncResponse {
        val categories = ${
          multiTenant
            ? 'if (since == null) categoryRepo.findByStoreIdOrderByUpdatedAtAsc(storeId) else categoryRepo.findByStoreIdAndUpdatedAtAfterOrderByUpdatedAtAsc(storeId, since)'
            : 'if (since == null) categoryRepo.findAllByOrderByUpdatedAtAsc() else categoryRepo.findByUpdatedAtAfterOrderByUpdatedAtAsc(since)'
        }
        val products = productRepo.findUpdatedSinceWithCategory(${multiTenant ? 'storeId, ' : ''}since)
        return SyncResponse(
            serverTime = OffsetDateTime.now(ZoneOffset.UTC),
            since = since,
            categories = categories.map { it.toResponse() },
            products = products.map { it.toResponse() }
        )
    }

    private fun resolveCategory(categoryId: String?${multiTenant ? ', storeId: UUID' : ''}): ProductCategoryEntity? {
        val cleanId = categoryId?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val category = ${
          multiTenant
            ? 'categoryRepo.findByIdAndStoreId(cleanId, storeId)'
            : 'categoryRepo.findById(cleanId).orElse(null)'
        }
        return category?.takeIf { it.deletedAt == null }
    }

    private fun ProductCategoryEntity.toResponse() = CategoryResponse(
        id = id,
        ${multiTenant ? 'storeId = storeId.toString(),' : ''}
        name = name,
        createdAt = createdAt,
        updatedAt = updatedAt,
        deletedAt = deletedAt
    )

    private fun ProductEntity.toResponse() = ProductResponse(
        id = id,
        ${multiTenant ? 'storeId = storeId.toString(),' : ''}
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
`;

  const controller = `package com.catalogo.controller

import com.catalogo.dto.CategoryRequest
import com.catalogo.dto.CategoryResponse
import com.catalogo.dto.ProductRequest
import com.catalogo.dto.ProductResponse
import com.catalogo.dto.SyncResponse
import com.catalogo.service.CatalogService
import jakarta.validation.Valid
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.CrossOrigin
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
${multiTenant ? 'import org.springframework.web.bind.annotation.RequestHeader' : ''}
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.OffsetDateTime
${multiTenant ? 'import java.util.UUID' : ''}

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = ["*"])
class CatalogController(
    private val service: CatalogService
) {
    @GetMapping("/categories")
    fun listCategories(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @RequestParam(defaultValue = "false") includeDeleted: Boolean
    ): List<CategoryResponse> = service.listCategories(${multiTenant ? 'storeId, ' : ''}includeDeleted)

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    fun createCategory(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @Valid @RequestBody request: CategoryRequest
    ): CategoryResponse = service.createCategory(${multiTenant ? 'storeId, ' : ''}request)

    @PutMapping("/categories/{id}")
    fun updateCategory(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @PathVariable id: String,
        @Valid @RequestBody request: CategoryRequest
    ): CategoryResponse = service.updateCategory(id, ${multiTenant ? 'storeId, ' : ''}request)

    @DeleteMapping("/categories/{id}")
    fun deleteCategory(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @PathVariable id: String
    ): CategoryResponse = service.deleteCategory(id${multiTenant ? ', storeId' : ''})

    @GetMapping("/products")
    fun listProducts(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @RequestParam(required = false) search: String?,
        @RequestParam(required = false) barcode: String?,
        @RequestParam(required = false) categoryId: String?,
        @RequestParam(defaultValue = "false") includeDeleted: Boolean
    ): List<ProductResponse> = service.listProducts(${multiTenant ? 'storeId, ' : ''}search, barcode, categoryId, includeDeleted)

    @GetMapping("/products/{id}")
    fun getProduct(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @PathVariable id: String
    ): ProductResponse = service.getProduct(id${multiTenant ? ', storeId' : ''})

    @PostMapping("/products")
    @ResponseStatus(HttpStatus.CREATED)
    fun createProduct(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @Valid @RequestBody request: ProductRequest
    ): ProductResponse = service.createProduct(${multiTenant ? 'storeId, ' : ''}request)

    @PutMapping("/products/{id}")
    fun updateProduct(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @PathVariable id: String,
        @Valid @RequestBody request: ProductRequest
    ): ProductResponse = service.updateProduct(id, ${multiTenant ? 'storeId, ' : ''}request)

    @DeleteMapping("/products/{id}")
    fun deleteProduct(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @PathVariable id: String
    ): ProductResponse = service.deleteProduct(id${multiTenant ? ', storeId' : ''})

    @GetMapping("/sync")
    fun sync(
        ${multiTenant ? '@RequestHeader("X-Store-Id") storeId: UUID,' : ''}
        @RequestParam(required = false)
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
        since: OffsetDateTime?
    ): SyncResponse = service.sync(${multiTenant ? 'storeId, ' : ''}since)
}
`;

  const exceptionHandler = `package com.catalogo.exception

import com.catalogo.dto.ErrorResponse
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.MethodArgumentNotValidException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice

class NotFoundException(message: String) : RuntimeException(message)
class ConflictException(message: String) : RuntimeException(message)

@RestControllerAdvice
class GlobalExceptionHandler {

    @ExceptionHandler(NotFoundException::class)
    fun handleNotFound(ex: NotFoundException) =
        ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(ErrorResponse("NOT_FOUND", ex.message ?: "Recurso no encontrado"))

    @ExceptionHandler(ConflictException::class)
    fun handleConflict(ex: ConflictException) =
        ResponseEntity.status(HttpStatus.CONFLICT)
            .body(ErrorResponse("DUPLICATE_NAME_KEY", ex.message ?: "Registro duplicado"))

    @ExceptionHandler(DataIntegrityViolationException::class)
    fun handleDataIntegrity(ex: DataIntegrityViolationException) =
        ResponseEntity.status(HttpStatus.CONFLICT)
            .body(ErrorResponse("DUPLICATE_KEY", "Violación de restricción única en PostgreSQL"))

    @ExceptionHandler(MethodArgumentNotValidException::class)
    fun handleValidation(ex: MethodArgumentNotValidException): ResponseEntity<ErrorResponse> {
        val message = ex.bindingResult.fieldErrors.firstOrNull()?.defaultMessage ?: "Solicitud inválida"
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(ErrorResponse("VALIDATION_ERROR", message))
    }
}
`;

  const dockerfile = `FROM gradle:8.11-jdk21 AS build
WORKDIR /app
COPY . .
RUN gradle bootJar --no-daemon

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/build/libs/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
`;

  const readme = `# Catálogo Backend — Kotlin + Spring Boot 3.4 + PostgreSQL

Backend REST offline-first con Spring Boot 3.4, Spring Data JPA (Hibernate 6), PostgreSQL y migraciones Flyway.${
    multiTenant ? ' Incluye aislamiento por X-Store-Id (UUID).' : ''
  }

## Inicio rápido
1. Levanta PostgreSQL 16:
   \`\`\`bash
   docker compose up -d
   \`\`\`
2. Ejecuta Spring Boot:
   \`\`\`bash
   ./gradlew bootRun
   \`\`\`
   Flyway aplicará \`db/migration/V1__init.sql\` y Hibernate validará el esquema (\`ddl-auto: validate\`).
`;

  return [
    {
      path: 'src/main/resources/db/migration/V1__init.sql',
      folder: 'db/migration',
      name: 'V1__init.sql',
      language: 'sql',
      summary: 'Migración Flyway con tablas product_categories, products, índices y FK ON DELETE SET NULL.',
      content: buildInitSql(multiTenant),
    },
    {
      path: 'src/main/kotlin/com/catalogo/CatalogoApplication.kt',
      folder: 'com/catalogo',
      name: 'CatalogoApplication.kt',
      language: 'kotlin',
      summary: 'Punto de entrada de la aplicación Spring Boot en Kotlin.',
      content: mainApp,
    },
    {
      path: 'src/main/kotlin/com/catalogo/entity/ProductCategoryEntity.kt',
      folder: 'entity',
      name: 'ProductCategoryEntity.kt',
      language: 'kotlin',
      summary: 'Entidad JPA para product_categories con name_key único y soft delete (deleted_at).',
      content: categoryEntity,
    },
    {
      path: 'src/main/kotlin/com/catalogo/entity/ProductEntity.kt',
      folder: 'entity',
      name: 'ProductEntity.kt',
      language: 'kotlin',
      summary: 'Entidad JPA para products con BigDecimal NUMERIC(14,2), TEXT[] de PostgreSQL y ManyToOne a categoría.',
      content: productEntity,
    },
    {
      path: 'src/main/kotlin/com/catalogo/util/TextNormalizer.kt',
      folder: 'util',
      name: 'TextNormalizer.kt',
      language: 'kotlin',
      summary: 'Normalización de name_key (minúsculas, sin tildes, sin espacios dobles) y generación de IDs slug.',
      content: textNormalizer,
    },
    {
      path: 'src/main/kotlin/com/catalogo/dto/ApiDtos.kt',
      folder: 'dto',
      name: 'ApiDtos.kt',
      language: 'kotlin',
      summary: 'DTOs JSON exactos con validación Jakarta y tipos BigDecimal / OffsetDateTime.',
      content: dtos,
    },
    {
      path: 'src/main/kotlin/com/catalogo/repository/Repositories.kt',
      folder: 'repository',
      name: 'Repositories.kt',
      language: 'kotlin',
      summary: 'Repositorios Spring Data JPA con LEFT JOIN FETCH para devolver category y detachCategory en borrado.',
      content: repositories,
    },
    {
      path: 'src/main/kotlin/com/catalogo/service/CatalogService.kt',
      folder: 'service',
      name: 'CatalogService.kt',
      language: 'kotlin',
      summary: 'Lógica transaccional: validación de duplicados, renombre sin tocar productos, soft delete y sync delta.',
      content: service,
    },
    {
      path: 'src/main/kotlin/com/catalogo/controller/CatalogController.kt',
      folder: 'controller',
      name: 'CatalogController.kt',
      language: 'kotlin',
      summary: 'Controlador REST para /api/categories, /api/products y /api/sync?since=<timestamp>.',
      content: controller,
    },
    {
      path: 'src/main/kotlin/com/catalogo/exception/GlobalExceptionHandler.kt',
      folder: 'exception',
      name: 'GlobalExceptionHandler.kt',
      language: 'kotlin',
      summary: 'Manejador global @RestControllerAdvice para 400, 404 y 409 Conflict.',
      content: exceptionHandler,
    },
    {
      path: 'src/main/resources/application.yml',
      folder: 'resources',
      name: 'application.yml',
      language: 'yaml',
      summary: 'Configuración de DataSource PostgreSQL, pool HikariCP, Hibernate validate y Flyway.',
      content: applicationYml,
    },
    {
      path: 'build.gradle.kts',
      folder: 'raíz',
      name: 'build.gradle.kts',
      language: 'kotlin',
      summary: 'Dependencias Spring Boot 3.4, Kotlin 2.1, JPA, Flyway y driver PostgreSQL.',
      content: buildGradle,
    },
    {
      path: 'settings.gradle.kts',
      folder: 'raíz',
      name: 'settings.gradle.kts',
      language: 'kotlin',
      summary: 'Nombre del proyecto raíz Gradle.',
      content: settingsGradle,
    },
    {
      path: 'docker-compose.yml',
      folder: 'raíz',
      name: 'docker-compose.yml',
      language: 'yaml',
      summary: 'Servicio PostgreSQL 16 Alpine con volumen persistente y healthcheck.',
      content: DOCKER_COMPOSE_YML,
    },
    {
      path: '.env.example',
      folder: 'raíz',
      name: '.env.example',
      language: 'properties',
      summary: 'Variables de entorno para la base de datos PostgreSQL y puerto.',
      content: ENV_EXAMPLE,
    },
    {
      path: 'src/main/resources/db/seed.sql',
      folder: 'db/migration',
      name: 'seed.sql',
      language: 'sql',
      summary: 'Datos semilla de ejemplo (Coca-Cola 1.5L, Bebidas y Aseo del Hogar).',
      content: SEED_SQL(multiTenant),
    },
    {
      path: 'Dockerfile',
      folder: 'raíz',
      name: 'Dockerfile',
      language: 'dockerfile',
      summary: 'Build multi-etapa con bootJar de Spring Boot sobre Eclipse Temurin JRE 21.',
      content: dockerfile,
    },
    {
      path: 'README.md',
      folder: 'raíz',
      name: 'README.md',
      language: 'markdown',
      summary: 'Instrucciones de arranque rápido y referencia de endpoints.',
      content: readme,
    },
  ];
}
