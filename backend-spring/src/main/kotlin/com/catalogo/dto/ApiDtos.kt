package com.catalogo.dto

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
