package com.catalogo.repository

import com.catalogo.entity.ProductCategoryEntity
import com.catalogo.entity.ProductEntity
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param
import java.time.OffsetDateTime


interface ProductCategoryRepository : JpaRepository<ProductCategoryEntity, String> {
    fun findAllByDeletedAtIsNullOrderByNameAsc(): List<ProductCategoryEntity>
    fun findByNameKeyAndDeletedAtIsNull(nameKey: String): ProductCategoryEntity?
    fun findByUpdatedAtAfterOrderByUpdatedAtAsc(since: OffsetDateTime): List<ProductCategoryEntity>
    fun findAllByOrderByUpdatedAtAsc(): List<ProductCategoryEntity>
}

interface ProductRepository : JpaRepository<ProductEntity, String> {

    @Query("""
        SELECT p FROM ProductEntity p
        LEFT JOIN FETCH p.category c
        WHERE (:includeDeleted = true OR p.deletedAt IS NULL)
          AND (:search IS NULL OR p.nameKey LIKE CONCAT('%', :search, '%'))
          AND (:barcode IS NULL OR p.barcode = :barcode)
          AND (:categoryId IS NULL OR c.id = :categoryId)
        ORDER BY p.name ASC
    """)
    fun searchWithCategory(
        
        @Param("search") search: String?,
        @Param("barcode") barcode: String?,
        @Param("categoryId") categoryId: String?,
        @Param("includeDeleted") includeDeleted: Boolean
    ): List<ProductEntity>

    @Query("""
        SELECT p FROM ProductEntity p
        LEFT JOIN FETCH p.category
        WHERE p.id = :id
    """)
    fun findByIdWithCategory(@Param("id") id: String): ProductEntity?

    @Query("""
        SELECT p FROM ProductEntity p
        LEFT JOIN FETCH p.category
        WHERE (:since IS NULL OR p.updatedAt > :since)
        ORDER BY p.updatedAt ASC
    """)
    fun findUpdatedSinceWithCategory(
        
        @Param("since") since: OffsetDateTime?
    ): List<ProductEntity>

    fun findByNameKeyAndDeletedAtIsNull(nameKey: String): ProductEntity?

    @Modifying
    @Query("""
        UPDATE ProductEntity p
        SET p.category = NULL, p.updatedAt = :now
        WHERE p.category.id = :categoryId
    """)
    fun detachCategory(
        
        @Param("categoryId") categoryId: String,
        @Param("now") now: OffsetDateTime
    ): Int
}
