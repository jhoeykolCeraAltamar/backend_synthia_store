package com.catalogo.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.OffsetDateTime
import java.time.ZoneOffset


@Entity
@Table(name = "product_categories")
class ProductCategoryEntity(
    @Id
    @Column(name = "id", length = 120, nullable = false)
    var id: String,

    

    @Column(name = "name", length = 120, nullable = false)
    var name: String,

    @Column(name = "name_key", length = 120, nullable = false, unique = true)
    var nameKey: String,

    @Column(name = "created_at", nullable = false)
    var createdAt: OffsetDateTime = OffsetDateTime.now(ZoneOffset.UTC),

    @Column(name = "updated_at", nullable = false)
    var updatedAt: OffsetDateTime = OffsetDateTime.now(ZoneOffset.UTC),

    @Column(name = "deleted_at")
    var deletedAt: OffsetDateTime? = null
)
