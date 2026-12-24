package com.catalogo.entity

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


@Entity
@Table(name = "products")
class ProductEntity(
    @Id
    @Column(name = "id", length = 120, nullable = false)
    var id: String,

    

    @Column(name = "name", length = 200, nullable = false)
    var name: String,

    @Column(name = "name_key", length = 200, nullable = false, unique = true)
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
