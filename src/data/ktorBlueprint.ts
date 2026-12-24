import type { ProjectFile } from '../types/blueprint';
import { buildInitSql, DOCKER_COMPOSE_YML, ENV_EXAMPLE, SEED_SQL } from './sqlTemplates';

export function buildKtorProject(multiTenant: boolean): ProjectFile[] {
  const storeParamDoc = multiTenant
    ? ' Se requiere el encabezado HTTP X-Store-Id (UUID) en todas las rutas /api/*.'
    : '';

  const settingsGradle = `rootProject.name = "catalogo-ktor-backend"
`;

  const gradleProperties = `kotlin.code.style=official
org.gradle.jvmargs=-Xmx1024m
`;

  const buildGradle = `plugins {
    kotlin("jvm") version "2.1.0"
    kotlin("plugin.serialization") version "2.1.0"
    id("io.ktor.plugin") version "3.0.3"
    application
}

group = "com.catalogo"
version = "1.0.0"

application {
    mainClass.set("io.ktor.server.netty.EngineMain")
}

repositories {
    mavenCentral()
}

val exposedVersion = "0.57.0"
val flywayVersion = "10.22.0"

dependencies {
    // Ktor Server
    implementation("io.ktor:ktor-server-core-jvm")
    implementation("io.ktor:ktor-server-netty-jvm")
    implementation("io.ktor:ktor-server-content-negotiation-jvm")
    implementation("io.ktor:ktor-serialization-kotlinx-json-jvm")
    implementation("io.ktor:ktor-server-status-pages-jvm")
    implementation("io.ktor:ktor-server-cors-jvm")
    implementation("io.ktor:ktor-server-call-logging-jvm")
    implementation("io.ktor:ktor-server-config-yaml-jvm")

    // PostgreSQL + HikariCP + Flyway
    implementation("org.postgresql:postgresql:42.7.4")
    implementation("com.zaxxer:HikariCP:6.2.1")
    implementation("org.flywaydb:flyway-core:$flywayVersion")
    implementation("org.flywaydb:flyway-database-postgresql:$flywayVersion")

    // Exposed ORM (SQL DSL)
    implementation("org.jetbrains.exposed:exposed-core:$exposedVersion")
    implementation("org.jetbrains.exposed:exposed-jdbc:$exposedVersion")
    implementation("org.jetbrains.exposed:exposed-java-time:$exposedVersion")

    // Logging
    implementation("ch.qos.logback:logback-classic:1.5.12")

    // Tests
    testImplementation("io.ktor:ktor-server-test-host-jvm")
    testImplementation("org.jetbrains.kotlin:kotlin-test-junit5:2.1.0")
}

kotlin {
    jvmToolchain(21)
}
`;

  const applicationConf = `ktor {
    deployment {
        port = 8080
        port = \${?PORT}
    }
    application {
        modules = [ com.catalogo.ApplicationKt.module ]
    }
}

database {
    jdbcUrl = "jdbc:postgresql://localhost:5432/catalogo"
    jdbcUrl = \${?DB_URL}
    user = "catalogo_user"
    user = \${?DB_USER}
    password = "catalogo_secret"
    password = \${?DB_PASSWORD}
    maxPoolSize = 10
    maxPoolSize = \${?DB_POOL_SIZE}
}
`;

  const logbackXml = `<configuration>
    <appender name="STDOUT" class="ch.qos.logback.core.ConsoleAppender">
        <encoder>
            <pattern>%d{YYYY-MM-dd HH:mm:ss.SSS} [%thread] %-5level %logger{36} - %msg%n</pattern>
        </encoder>
    </appender>
    <root level="INFO">
        <appender-ref ref="STDOUT"/>
    </root>
    <logger name="Exposed" level="INFO"/>
</configuration>
`;

  const textNormalizer = `package com.catalogo.util

import java.text.Normalizer
import java.util.Locale

object TextNormalizer {
    private val diacriticsRegex = Regex("\\\\p{InCombiningDiacriticalMarks}+")
    private val multiSpaceRegex = Regex("\\\\s+")
    private val nonSlugRegex = Regex("[^a-z0-9]+")

    /**
     * Genera name_key: sin tildes, minúsculas y sin espacios dobles.
     * Ej: "  Bebidas   Frías  " -> "bebidas frias"
     */
    fun toNameKey(input: String): String {
        val trimmed = input.trim()
        val decomposed = Normalizer.normalize(trimmed, Normalizer.Form.NFD)
        val withoutAccents = diacriticsRegex.replace(decomposed, "")
        return multiSpaceRegex
            .replace(withoutAccents.lowercase(Locale.ROOT), " ")
            .trim()
    }

    /**
     * Genera un ID legible cuando el cliente no envía uno.
     * Ej: "Coca-Cola 1.5L" -> "coca-cola-1-5l"
     */
    fun toSlugId(input: String): String {
        val key = toNameKey(input)
        return nonSlugRegex.replace(key, "-").trim('-').ifBlank {
            java.util.UUID.randomUUID().toString()
        }
    }
}
`;

  const bigDecimalSerializer = `package com.catalogo.util

import kotlinx.serialization.KSerializer
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonEncoder
import kotlinx.serialization.json.JsonUnquotedLiteral
import kotlinx.serialization.json.jsonPrimitive
import java.math.BigDecimal
import java.math.RoundingMode

/**
 * Serializa BigDecimal como número JSON exacto (NUMERIC(14,2))
 * sin pasar por Double/Float para evitar desfases de centavos.
 */
object BigDecimalSerializer : KSerializer<BigDecimal> {
    override val descriptor: SerialDescriptor =
        PrimitiveSerialDescriptor("BigDecimal", PrimitiveKind.STRING)

    override fun serialize(encoder: Encoder, value: BigDecimal) {
        val scaled = value.setScale(2, RoundingMode.HALF_UP)
        if (encoder is JsonEncoder) {
            encoder.encodeJsonElement(JsonUnquotedLiteral(scaled.toPlainString()))
        } else {
            encoder.encodeString(scaled.toPlainString())
        }
    }

    override fun deserialize(decoder: Decoder): BigDecimal {
        val raw = if (decoder is JsonDecoder) {
            decoder.decodeJsonElement().jsonPrimitive.content
        } else {
            decoder.decodeString()
        }
        return BigDecimal(raw).setScale(2, RoundingMode.HALF_UP)
    }
}
`;

  const databaseFactory = `package com.catalogo.config

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import io.ktor.server.application.Application
import kotlinx.coroutines.Dispatchers
import org.flywaydb.core.Flyway
import org.jetbrains.exposed.sql.Database
import org.jetbrains.exposed.sql.transactions.experimental.newSuspendedTransaction

object DatabaseFactory {
    private lateinit var dataSource: HikariDataSource

    fun init(application: Application) {
        val dbConfig = application.environment.config.config("database")
        val jdbcUrl = dbConfig.property("jdbcUrl").getString()
        val user = dbConfig.property("user").getString()
        val password = dbConfig.property("password").getString()
        val maxPoolSize = dbConfig.property("maxPoolSize").getString().toInt()

        val hikariConfig = HikariConfig().apply {
            this.jdbcUrl = jdbcUrl
            this.username = user
            this.password = password
            this.maximumPoolSize = maxPoolSize
            this.driverClassName = "org.postgresql.Driver"
            this.isAutoCommit = false
            this.transactionIsolation = "TRANSACTION_REPEATABLE_READ"
            validate()
        }

        dataSource = HikariDataSource(hikariConfig)

        // Ejecuta migraciones Flyway automáticamente al iniciar
        Flyway.configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration")
            .baselineOnMigrate(true)
            .load()
            .migrate()

        Database.connect(dataSource)
    }

    suspend fun <T> dbQuery(block: suspend () -> T): T =
        newSuspendedTransaction(Dispatchers.IO) { block() }

    fun close() {
        if (::dataSource.isInitialized && !dataSource.isClosed) {
            dataSource.close()
        }
    }
}
`;

  const tables = `package com.catalogo.db

import org.jetbrains.exposed.sql.Column
import org.jetbrains.exposed.sql.ColumnType
import org.jetbrains.exposed.sql.ReferenceOption
import org.jetbrains.exposed.sql.Table
import org.jetbrains.exposed.sql.javatime.timestampWithTimeZone
import org.jetbrains.exposed.sql.statements.api.PreparedStatementApi
import org.jetbrains.exposed.sql.statements.jdbc.JdbcConnectionImpl
import org.jetbrains.exposed.sql.transactions.TransactionManager
import java.sql.Array as SqlArray

/**
 * Tipo de columna personalizado para mapear PostgreSQL TEXT[] en Exposed.
 */
class TextArrayColumnType : ColumnType<List<String>>() {
    override fun sqlType(): String = "TEXT[]"

    override fun valueFromDB(value: Any): List<String> = when (value) {
        is SqlArray -> {
            val raw = value.array
            if (raw is Array<*>) raw.filterIsInstance<String>() else emptyList()
        }
        is Array<*> -> value.filterIsInstance<String>()
        else -> emptyList()
    }

    override fun setParameter(stmt: PreparedStatementApi, index: Int, value: Any?) {
        val list = when (value) {
            is List<*> -> value.filterIsInstance<String>()
            else -> emptyList()
        }
        val conn = (TransactionManager.current().connection as JdbcConnectionImpl).connection
        val sqlArray = conn.createArrayOf("text", list.toTypedArray())
        stmt[index] = sqlArray
    }

    override fun notNullValueToDB(value: List<String>): Any = value.toTypedArray()
}

fun Table.textArray(name: String): Column<List<String>> = registerColumn(name, TextArrayColumnType())

object ProductCategoriesTable : Table("product_categories") {
    val id = varchar("id", 120)
    ${multiTenant ? 'val storeId = uuid("store_id")' : '// Modo single-tenant (agrega storeId = uuid("store_id") para SaaS)'}
    val name = varchar("name", 120)
    val nameKey = varchar("name_key", 120)${multiTenant ? '' : '.uniqueIndex()'}
    val createdAt = timestampWithTimeZone("created_at")
    val updatedAt = timestampWithTimeZone("updated_at")
    val deletedAt = timestampWithTimeZone("deleted_at").nullable()

    override val primaryKey = PrimaryKey(id)
    ${multiTenant ? 'init { uniqueIndex("uq_product_categories_store_name_key", storeId, nameKey) }' : ''}
}

object ProductsTable : Table("products") {
    val id = varchar("id", 120)
    ${multiTenant ? 'val storeId = uuid("store_id")' : '// Modo single-tenant'}
    val name = varchar("name", 200)
    val nameKey = varchar("name_key", 200)${multiTenant ? '' : '.uniqueIndex()'}
    val aliases = textArray("aliases")
    val defaultUnit = varchar("default_unit", 40)

    val lastPrice = decimal("last_price", 14, 2)
    val costPrice = decimal("cost_price", 14, 2).nullable()
    val salePrice = decimal("sale_price", 14, 2).nullable()
    val minPrice = decimal("min_price", 14, 2).nullable()
    val maxPrice = decimal("max_price", 14, 2).nullable()

    val stock = integer("stock").nullable()
    val barcode = varchar("barcode", 80).nullable()
    val timesScanned = integer("times_scanned")
    val totalUnitsTracked = integer("total_units_tracked")
    val lastSupplier = varchar("last_supplier", 160).nullable()
    val notes = text("notes").nullable()

    val categoryId = reference(
        name = "category_id",
        refColumn = ProductCategoriesTable.id,
        onDelete = ReferenceOption.SET_NULL,
        onUpdate = ReferenceOption.CASCADE
    ).nullable()

    val lastSeenAt = timestampWithTimeZone("last_seen_at")
    val createdAt = timestampWithTimeZone("created_at")
    val updatedAt = timestampWithTimeZone("updated_at")
    val deletedAt = timestampWithTimeZone("deleted_at").nullable()

    override val primaryKey = PrimaryKey(id)
    ${multiTenant ? 'init { uniqueIndex("uq_products_store_name_key", storeId, nameKey) }' : ''}
}
`;

  const dtos = `package com.catalogo.dto

import com.catalogo.util.BigDecimalSerializer
import kotlinx.serialization.Serializable
import java.math.BigDecimal

@Serializable
data class CategoryRequest(
    val id: String? = null,
    val name: String,
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class CategoryResponse(
    val id: String,
    ${multiTenant ? 'val storeId: String,' : ''}
    val name: String,
    val createdAt: String,
    val updatedAt: String,
    val deletedAt: String? = null
)

@Serializable
data class ProductRequest(
    val id: String? = null,
    val name: String,
    val aliases: List<String> = emptyList(),
    val defaultUnit: String = "unidad",
    @Serializable(with = BigDecimalSerializer::class)
    val lastPrice: BigDecimal = BigDecimal.ZERO,
    @Serializable(with = BigDecimalSerializer::class)
    val costPrice: BigDecimal? = null,
    @Serializable(with = BigDecimalSerializer::class)
    val salePrice: BigDecimal? = null,
    @Serializable(with = BigDecimalSerializer::class)
    val minPrice: BigDecimal? = null,
    @Serializable(with = BigDecimalSerializer::class)
    val maxPrice: BigDecimal? = null,
    val timesScanned: Int = 1,
    val totalUnitsTracked: Int = 1,
    val lastSupplier: String? = null,
    val categoryId: String? = null,
    val notes: String? = null,
    val stock: Int? = null,
    val barcode: String? = null,
    val lastSeenAt: String? = null,
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class ProductResponse(
    val id: String,
    ${multiTenant ? 'val storeId: String,' : ''}
    val name: String,
    val aliases: List<String>,
    val defaultUnit: String,
    @Serializable(with = BigDecimalSerializer::class)
    val lastPrice: BigDecimal,
    @Serializable(with = BigDecimalSerializer::class)
    val costPrice: BigDecimal? = null,
    @Serializable(with = BigDecimalSerializer::class)
    val salePrice: BigDecimal? = null,
    @Serializable(with = BigDecimalSerializer::class)
    val minPrice: BigDecimal? = null,
    @Serializable(with = BigDecimalSerializer::class)
    val maxPrice: BigDecimal? = null,
    val timesScanned: Int,
    val totalUnitsTracked: Int,
    val lastSupplier: String? = null,
    val categoryId: String? = null,
    val category: String? = null,
    val notes: String? = null,
    val stock: Int? = null,
    val barcode: String? = null,
    val lastSeenAt: String,
    val createdAt: String,
    val updatedAt: String,
    val deletedAt: String? = null
)

@Serializable
data class SyncResponse(
    val serverTime: String,
    val since: String? = null,
    val categories: List<CategoryResponse>,
    val products: List<ProductResponse>
)

@Serializable
data class ErrorResponse(
    val code: String,
    val message: String
)
`;

  const categoryRepo = `package com.catalogo.repository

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
${multiTenant ? 'import java.util.UUID' : ''}

class CategoryRepository {

    suspend fun findAll(${multiTenant ? 'storeId: UUID, ' : ''}includeDeleted: Boolean = false): List<CategoryResponse> = dbQuery {
        val query = ProductCategoriesTable.selectAll()
        ${multiTenant ? 'query.andWhere { ProductCategoriesTable.storeId eq storeId }' : ''}
        if (!includeDeleted) {
            query.andWhere { ProductCategoriesTable.deletedAt.isNull() }
        }
        query.orderBy(ProductCategoriesTable.name to SortOrder.ASC).map(::toResponse)
    }

    suspend fun findUpdatedSince(${multiTenant ? 'storeId: UUID, ' : ''}since: OffsetDateTime?): List<CategoryResponse> = dbQuery {
        val query = ProductCategoriesTable.selectAll()
        ${multiTenant ? 'query.andWhere { ProductCategoriesTable.storeId eq storeId }' : ''}
        if (since != null) {
            query.andWhere { ProductCategoriesTable.updatedAt greater since }
        }
        query.orderBy(ProductCategoriesTable.updatedAt to SortOrder.ASC).map(::toResponse)
    }

    suspend fun create(${multiTenant ? 'storeId: UUID, ' : ''}request: CategoryRequest): CategoryResponse = dbQuery {
        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre de la categoría es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val duplicate = ProductCategoriesTable.selectAll()
            .where {
                ${multiTenant ? '(ProductCategoriesTable.storeId eq storeId) and ' : ''}(ProductCategoriesTable.nameKey eq nameKey) and ProductCategoriesTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (duplicate != null) {
            throw ConflictException("Ya existe una categoría equivalente: '\${duplicate[ProductCategoriesTable.name]}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: "cat-\${TextNormalizer.toSlugId(cleanName)}"
        val createdAt = request.createdAt?.let { OffsetDateTime.parse(it) } ?: now
        val updatedAt = request.updatedAt?.let { OffsetDateTime.parse(it) } ?: now

        ProductCategoriesTable.insert {
            it[ProductCategoriesTable.id] = id
            ${multiTenant ? 'it[ProductCategoriesTable.storeId] = storeId' : ''}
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
    suspend fun update(id: String, ${multiTenant ? 'storeId: UUID, ' : ''}request: CategoryRequest): CategoryResponse = dbQuery {
        val existing = ProductCategoriesTable.selectAll()
            .where { ${multiTenant ? '(ProductCategoriesTable.storeId eq storeId) and ' : ''}(ProductCategoriesTable.id eq id) }
            .singleOrNull() ?: throw NotFoundException("Categoría '$id' no encontrada")

        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre de la categoría es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = ProductCategoriesTable.selectAll()
            .where {
                ${multiTenant ? '(ProductCategoriesTable.storeId eq storeId) and ' : ''}(ProductCategoriesTable.nameKey eq nameKey) and
                    (ProductCategoriesTable.id neq id) and
                    ProductCategoriesTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (conflict != null) {
            throw ConflictException("Ya existe otra categoría con el nombre '\${conflict[ProductCategoriesTable.name]}'")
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
    suspend fun softDelete(id: String${multiTenant ? ', storeId: UUID' : ''}): CategoryResponse = dbQuery {
        ProductCategoriesTable.selectAll()
            .where { ${multiTenant ? '(ProductCategoriesTable.storeId eq storeId) and ' : ''}(ProductCategoriesTable.id eq id) }
            .singleOrNull() ?: throw NotFoundException("Categoría '$id' no encontrada")

        val now = OffsetDateTime.now(ZoneOffset.UTC)

        ProductsTable.update({
            ${multiTenant ? '(ProductsTable.storeId eq storeId) and ' : ''}(ProductsTable.categoryId eq id)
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
        ${multiTenant ? 'storeId = row[ProductCategoriesTable.storeId].toString(),' : ''}
        name = row[ProductCategoriesTable.name],
        createdAt = row[ProductCategoriesTable.createdAt].toString(),
        updatedAt = row[ProductCategoriesTable.updatedAt].toString(),
        deletedAt = row[ProductCategoriesTable.deletedAt]?.toString()
    )
}
`;

  const productRepo = `package com.catalogo.repository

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
${multiTenant ? 'import java.util.UUID' : ''}

class ProductRepository {

    private fun joinedQuery() = ProductsTable.join(
        otherTable = ProductCategoriesTable,
        joinType = JoinType.LEFT,
        onColumn = ProductsTable.categoryId,
        otherColumn = ProductCategoriesTable.id
    ).selectAll()

    suspend fun findAll(
        ${multiTenant ? 'storeId: UUID,' : ''}
        search: String? = null,
        barcode: String? = null,
        categoryId: String? = null,
        includeDeleted: Boolean = false
    ): List<ProductResponse> = dbQuery {
        val query = joinedQuery()
        ${multiTenant ? 'query.andWhere { ProductsTable.storeId eq storeId }' : ''}
        if (!includeDeleted) {
            query.andWhere { ProductsTable.deletedAt.isNull() }
        }
        if (!search.isNullOrBlank()) {
            val pattern = "%\${TextNormalizer.toNameKey(search)}%"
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

    suspend fun findById(id: String${multiTenant ? ', storeId: UUID' : ''}): ProductResponse? = dbQuery {
        joinedQuery()
            .andWhere { ${multiTenant ? '(ProductsTable.storeId eq storeId) and ' : ''}(ProductsTable.id eq id) }
            .singleOrNull()
            ?.let(::toResponse)
    }

    suspend fun findUpdatedSince(${multiTenant ? 'storeId: UUID, ' : ''}since: OffsetDateTime?): List<ProductResponse> = dbQuery {
        val query = joinedQuery()
        ${multiTenant ? 'query.andWhere { ProductsTable.storeId eq storeId }' : ''}
        if (since != null) {
            query.andWhere { ProductsTable.updatedAt greater since }
        }
        query.orderBy(ProductsTable.updatedAt to SortOrder.ASC).map(::toResponse)
    }

    suspend fun create(${multiTenant ? 'storeId: UUID, ' : ''}request: ProductRequest): ProductResponse = dbQuery {
        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre del producto es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val duplicate = ProductsTable.selectAll()
            .where {
                ${multiTenant ? '(ProductsTable.storeId eq storeId) and ' : ''}(ProductsTable.nameKey eq nameKey) and ProductsTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (duplicate != null) {
            throw ConflictException("Ya existe un producto equivalente: '\${duplicate[ProductsTable.name]}'")
        }

        val now = OffsetDateTime.now(ZoneOffset.UTC)
        val id = request.id?.trim()?.takeIf { it.isNotEmpty() } ?: TextNormalizer.toSlugId(cleanName)

        ProductsTable.insert {
            it[ProductsTable.id] = id
            ${multiTenant ? 'it[ProductsTable.storeId] = storeId' : ''}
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

    suspend fun update(id: String, ${multiTenant ? 'storeId: UUID, ' : ''}request: ProductRequest): ProductResponse = dbQuery {
        ProductsTable.selectAll()
            .where { ${multiTenant ? '(ProductsTable.storeId eq storeId) and ' : ''}(ProductsTable.id eq id) }
            .singleOrNull() ?: throw NotFoundException("Producto '$id' no encontrado")

        val cleanName = request.name.trim()
        require(cleanName.isNotBlank()) { "El nombre del producto es obligatorio" }

        val nameKey = TextNormalizer.toNameKey(cleanName)
        val conflict = ProductsTable.selectAll()
            .where {
                ${multiTenant ? '(ProductsTable.storeId eq storeId) and ' : ''}(ProductsTable.nameKey eq nameKey) and
                    (ProductsTable.id neq id) and
                    ProductsTable.deletedAt.isNull()
            }
            .singleOrNull()

        if (conflict != null) {
            throw ConflictException("Ya existe otro producto con el nombre '\${conflict[ProductsTable.name]}'")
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

    suspend fun softDelete(id: String${multiTenant ? ', storeId: UUID' : ''}): ProductResponse = dbQuery {
        ProductsTable.selectAll()
            .where { ${multiTenant ? '(ProductsTable.storeId eq storeId) and ' : ''}(ProductsTable.id eq id) }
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
            ${multiTenant ? 'storeId = row[ProductsTable.storeId].toString(),' : ''}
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
`;

  const routes = `package com.catalogo.routes

import com.catalogo.dto.CategoryRequest
import com.catalogo.dto.ProductRequest
import com.catalogo.dto.SyncResponse
import com.catalogo.plugins.BadRequestException
import com.catalogo.plugins.NotFoundException
import com.catalogo.repository.CategoryRepository
import com.catalogo.repository.ProductRepository
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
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
${multiTenant ? 'import java.util.UUID' : ''}

fun Application.configureCatalogRoutes(
    categoryRepo: CategoryRepository = CategoryRepository(),
    productRepo: ProductRepository = ProductRepository()
) {
    routing {
        get("/health") {
            call.respond(mapOf("status" to "ok", "service" to "catalogo-ktor-backend"))
        }

        route("/api") {
            route("/categories") {
                get {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val includeDeleted = call.request.queryParameters["includeDeleted"] == "true"
                    call.respond(categoryRepo.findAll(${multiTenant ? 'storeId, ' : ''}includeDeleted))
                }

                post {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val request = call.receive<CategoryRequest>()
                    val created = categoryRepo.create(${multiTenant ? 'storeId, ' : ''}request)
                    call.respond(HttpStatusCode.Created, created)
                }

                put("/{id}") {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    val request = call.receive<CategoryRequest>()
                    call.respond(categoryRepo.update(id, ${multiTenant ? 'storeId, ' : ''}request))
                }

                delete("/{id}") {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    call.respond(categoryRepo.softDelete(id${multiTenant ? ', storeId' : ''}))
                }
            }

            route("/products") {
                get {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val search = call.request.queryParameters["search"]
                    val barcode = call.request.queryParameters["barcode"]
                    val categoryId = call.request.queryParameters["categoryId"]
                    val includeDeleted = call.request.queryParameters["includeDeleted"] == "true"
                    call.respond(productRepo.findAll(${multiTenant ? 'storeId, ' : ''}search, barcode, categoryId, includeDeleted))
                }

                get("/{id}") {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    val product = productRepo.findById(id${multiTenant ? ', storeId' : ''})
                        ?: throw NotFoundException("Producto '$id' no encontrado")
                    call.respond(product)
                }

                post {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val request = call.receive<ProductRequest>()
                    val created = productRepo.create(${multiTenant ? 'storeId, ' : ''}request)
                    call.respond(HttpStatusCode.Created, created)
                }

                put("/{id}") {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    val request = call.receive<ProductRequest>()
                    call.respond(productRepo.update(id, ${multiTenant ? 'storeId, ' : ''}request))
                }

                delete("/{id}") {
                    ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                    val id = call.parameters["id"] ?: throw BadRequestException("Falta el parámetro id")
                    call.respond(productRepo.softDelete(id${multiTenant ? ', storeId' : ''}))
                }
            }

            // Sincronización delta offline-first: GET /api/sync?since=2026-12-20T00:00:00Z
            get("/sync") {
                ${multiTenant ? 'val storeId = call.requireStoreId()' : ''}
                val sinceRaw = call.request.queryParameters["since"]?.trim()?.takeIf { it.isNotEmpty() }
                val since = sinceRaw?.let {
                    runCatching { OffsetDateTime.parse(it) }
                        .getOrElse { throw BadRequestException("Parámetro 'since' inválido; usa formato ISO-8601") }
                }

                val categories = categoryRepo.findUpdatedSince(${multiTenant ? 'storeId, ' : ''}since)
                val products = productRepo.findUpdatedSince(${multiTenant ? 'storeId, ' : ''}since)

                call.respond(
                    SyncResponse(
                        serverTime = OffsetDateTime.now(ZoneOffset.UTC).toString(),
                        since = since?.toString(),
                        categories = categories,
                        products = products
                    )
                )
            }
        }
    }
}
${
  multiTenant
    ? `
private fun ApplicationCall.requireStoreId(): UUID {
    val raw = request.headers["X-Store-Id"]
        ?: throw BadRequestException("Falta el encabezado obligatorio X-Store-Id")
    return runCatching { UUID.fromString(raw) }
        .getOrElse { throw BadRequestException("El encabezado X-Store-Id no es un UUID válido") }
}
`
    : ''
}`;

  const statusPages = `package com.catalogo.plugins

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
`;

  const applicationKt = `package com.catalogo

import com.catalogo.config.DatabaseFactory
import com.catalogo.plugins.configureStatusPages
import com.catalogo.routes.configureCatalogRoutes
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.install
import io.ktor.server.netty.EngineMain
import io.ktor.server.plugins.calllogging.CallLogging
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.cors.routing.CORS
import kotlinx.serialization.json.Json

fun main(args: Array<String>): Unit = EngineMain.main(args)

fun Application.module() {
    install(CallLogging)
    install(CORS) {
        anyHost()
        allowMethod(HttpMethod.Get)
        allowMethod(HttpMethod.Post)
        allowMethod(HttpMethod.Put)
        allowMethod(HttpMethod.Delete)
        allowHeader(HttpHeaders.ContentType)
        allowHeader(HttpHeaders.Authorization)
        ${multiTenant ? 'allowHeader("X-Store-Id")' : ''}
    }
    install(ContentNegotiation) {
        json(
            Json {
                ignoreUnknownKeys = true
                encodeDefaults = true
                explicitNulls = true
            }
        )
    }

    configureStatusPages()
    DatabaseFactory.init(this)
    monitor.subscribe(ApplicationStopped) { DatabaseFactory.close() }

    configureCatalogRoutes()
}
`;

  const dockerfile = `FROM gradle:8.11-jdk21 AS build
WORKDIR /app
COPY . .
RUN gradle buildFatJar --no-daemon

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/build/libs/*-all.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
`;

  const readme = `# Catálogo Backend — Kotlin + Ktor + PostgreSQL

Backend REST offline-first con Ktor 3, Exposed SQL DSL, HikariCP y migraciones automáticas Flyway.${storeParamDoc}

## Requisitos
- JDK 21+
- Docker y Docker Compose (para PostgreSQL 16)

## Inicio rápido
1. Copia \`.env.example\` a \`.env\` y ajusta tus credenciales.
2. Levanta PostgreSQL:
   \`\`\`bash
   docker compose up -d
   \`\`\`
3. Ejecuta el servidor Ktor:
   \`\`\`bash
   ./gradlew run
   \`\`\`
   Flyway ejecutará automáticamente \`db/migration/V1__init.sql\`.

## Endpoints principales
- \`GET /api/categories\` · \`POST /api/categories\` · \`PUT /api/categories/{id}\` · \`DELETE /api/categories/{id}\`
- \`GET /api/products\` · \`GET /api/products/{id}\` · \`POST /api/products\` · \`PUT /api/products/{id}\` · \`DELETE /api/products/{id}\`
- \`GET /api/sync?since=2026-12-20T00:00:00Z\`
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
      path: 'src/main/kotlin/com/catalogo/Application.kt',
      folder: 'com/catalogo',
      name: 'Application.kt',
      language: 'kotlin',
      summary: 'Punto de entrada Ktor: configura JSON, CORS, StatusPages, PostgreSQL y rutas REST.',
      content: applicationKt,
    },
    {
      path: 'src/main/kotlin/com/catalogo/config/DatabaseFactory.kt',
      folder: 'config',
      name: 'DatabaseFactory.kt',
      language: 'kotlin',
      summary: 'Pool HikariCP, ejecución automática de migraciones Flyway y transacciones suspendidas con Exposed.',
      content: databaseFactory,
    },
    {
      path: 'src/main/kotlin/com/catalogo/db/Tables.kt',
      folder: 'db',
      name: 'Tables.kt',
      language: 'kotlin',
      summary: 'Definición Exposed de las tablas y tipo personalizado para PostgreSQL TEXT[] en aliases.',
      content: tables,
    },
    {
      path: 'src/main/kotlin/com/catalogo/util/TextNormalizer.kt',
      folder: 'util',
      name: 'TextNormalizer.kt',
      language: 'kotlin',
      summary: 'Normaliza name_key en servidor (minúsculas, sin tildes, sin espacios dobles) y genera IDs slug.',
      content: textNormalizer,
    },
    {
      path: 'src/main/kotlin/com/catalogo/util/BigDecimalSerializer.kt',
      folder: 'util',
      name: 'BigDecimalSerializer.kt',
      language: 'kotlin',
      summary: 'Serialización exacta NUMERIC(14,2) en JSON usando BigDecimal (nunca Float/Double).',
      content: bigDecimalSerializer,
    },
    {
      path: 'src/main/kotlin/com/catalogo/dto/ApiDtos.kt',
      folder: 'dto',
      name: 'ApiDtos.kt',
      language: 'kotlin',
      summary: 'Contratos JSON compatibles con la app móvil: categorías, productos, sync delta y errores.',
      content: dtos,
    },
    {
      path: 'src/main/kotlin/com/catalogo/repository/CategoryRepository.kt',
      folder: 'repository',
      name: 'CategoryRepository.kt',
      language: 'kotlin',
      summary: 'CRUD con validación de duplicados name_key y soft delete que deja category_id = NULL en productos.',
      content: categoryRepo,
    },
    {
      path: 'src/main/kotlin/com/catalogo/repository/ProductRepository.kt',
      folder: 'repository',
      name: 'ProductRepository.kt',
      language: 'kotlin',
      summary: 'LEFT JOIN con categorías para devolver "category": c.name, búsqueda por name_key/barcode y sync delta.',
      content: productRepo,
    },
    {
      path: 'src/main/kotlin/com/catalogo/routes/CatalogRoutes.kt',
      folder: 'routes',
      name: 'CatalogRoutes.kt',
      language: 'kotlin',
      summary: 'Endpoints REST /api/categories, /api/products y /api/sync?since=<timestamp>.',
      content: routes,
    },
    {
      path: 'src/main/kotlin/com/catalogo/plugins/StatusPages.kt',
      folder: 'plugins',
      name: 'StatusPages.kt',
      language: 'kotlin',
      summary: 'Manejo global de errores HTTP 400, 404, 409 Conflict (duplicado 23505) y 500.',
      content: statusPages,
    },
    {
      path: 'src/main/resources/application.conf',
      folder: 'resources',
      name: 'application.conf',
      language: 'hocon',
      summary: 'Configuración de puerto HTTP y variables PostgreSQL con valores por defecto locales.',
      content: applicationConf,
    },
    {
      path: 'src/main/resources/logback.xml',
      folder: 'resources',
      name: 'logback.xml',
      language: 'xml',
      summary: 'Configuración de logs para Netty y Exposed.',
      content: logbackXml,
    },
    {
      path: 'build.gradle.kts',
      folder: 'raíz',
      name: 'build.gradle.kts',
      language: 'kotlin',
      summary: 'Dependencias Gradle para Ktor 3, Exposed, HikariCP, Flyway y driver PostgreSQL.',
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
      path: 'gradle.properties',
      folder: 'raíz',
      name: 'gradle.properties',
      language: 'properties',
      summary: 'Ajustes de memoria JVM y estilo Kotlin.',
      content: gradleProperties,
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
      summary: 'Build multi-etapa con FatJar de Ktor sobre Eclipse Temurin JRE 21.',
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
