package com.catalogo.dto

import com.catalogo.util.BigDecimalSerializer
import kotlinx.serialization.Serializable
import java.math.BigDecimal

@Serializable
data class CategoryRequest(
    val id: String? = null,
    val name: String,
    val createdAt: String? = null,
    val updatedAt: String? = null,
    val deletedAt: String? = null
)

@Serializable
data class CategoryResponse(
    val id: String,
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
    val updatedAt: String? = null,
    val deletedAt: String? = null
)

@Serializable
data class ProductResponse(
    val id: String,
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
data class SyncPushPullRequest(
    val since: String? = null,
    val categories: List<CategoryRequest> = emptyList(),
    val products: List<ProductRequest> = emptyList()
)

@Serializable
data class SyncAppliedSummary(
    val categoriesCreated: Int = 0,
    val categoriesUpdated: Int = 0,
    val categoriesDeleted: Int = 0,
    val productsCreated: Int = 0,
    val productsUpdated: Int = 0,
    val productsDeleted: Int = 0
)

@Serializable
data class SyncConflict(
    val entity: String,
    val clientId: String,
    val serverId: String,
    val reason: String,
    val serverUpdatedAt: String
)

@Serializable
data class SyncPushPullResponse(
    val serverTime: String,
    val since: String? = null,
    val applied: SyncAppliedSummary,
    val conflicts: List<SyncConflict> = emptyList(),
    val categoryIdMap: Map<String, String> = emptyMap(),
    val productIdMap: Map<String, String> = emptyMap(),
    val categories: List<CategoryResponse>,
    val products: List<ProductResponse>
)

@Serializable
data class ErrorResponse(
    val code: String,
    val message: String
)
