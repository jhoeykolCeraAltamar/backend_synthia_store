package com.catalogo.db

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
    // Modo single-tenant (agrega storeId = uuid("store_id") para SaaS)
    val name = varchar("name", 120)
    val nameKey = varchar("name_key", 120).uniqueIndex()
    val createdAt = timestampWithTimeZone("created_at")
    val updatedAt = timestampWithTimeZone("updated_at")
    val deletedAt = timestampWithTimeZone("deleted_at").nullable()

    override val primaryKey = PrimaryKey(id)
    
}

object ProductsTable : Table("products") {
    val id = varchar("id", 120)
    // Modo single-tenant
    val name = varchar("name", 200)
    val nameKey = varchar("name_key", 200).uniqueIndex()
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
    
}
