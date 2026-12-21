// @native
import { cropFile } from "@/dom/compress";
import { CustomEvent, File, FileReader, Image, confirmAsync, document, objectUrl, revokeUrl, scrollIntoView, sessionStorage, window, isLocalUrl } from "@/dom/browser";
import { Button, Div, H2, Label, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Input, Option, Select, Textarea } from "@/dom/forms";
import { useState, useRef, useEffect } from "react"
import { useNavigate, useParams, useLocation } from "@/dom/router"
import useRestaurantBackNavigation from "@/modules/Food/hooks/useRestaurantBackNavigation"
import RestaurantPageShell from "@/modules/Food/components/restaurant/RestaurantPageShell"
import { motion, AnimatePresence } from "@/dom/motion"
import {
  ArrowLeft,
  Trash2,
  Check,
  ChevronDown,
  Edit as EditIcon,
  Plus,
  X,
  Camera,
  ThumbsUp,
  ChevronLeft,
  ChevronRight,
  Loader2
} from "@/dom/lucide"
import { Switch } from "@/modules/Food/components/ui/switch"
// Removed getAllFoods and saveFood - now using menu API
import api from "@/services/api"
import { restaurantAPI, uploadAPI, mediaAPI } from "@/services/api"
import { toast } from "@/dom/toast"
import { ImageSourcePicker } from "@/modules/Food/components/ImageSourcePicker"
import ReusableImageLibraryModal from "@/modules/Food/components/ReusableImageLibraryModal"
import NameSuggestionField from "@/modules/Food/components/NameSuggestionField"
import Cropper from "@/dom/cropper"
import { draftFile } from "@/modules/Food/utils/draftFile"
import { isFlutterBridgeAvailable } from "@/modules/Food/utils/imageUploadUtils"
import { getFoodVariants } from "@/modules/Food/utils/foodVariants"
import { compressImage } from "@/shared/utils/imageCompression"
const debugLog = (...args) => { }
const debugWarn = (...args) => { }
const debugError = (...args) => { }

const INVENTORY_RECOMMENDED_KEY = "restaurant_inventory_recommended_map"

const getUploadErrorMessage = (error, fileName = "image") => {
  const message =
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Please try again."
  return `Failed to upload ${fileName}: ${message}`
}

const createVariantDraft = (variant = {}) => ({
  localId: String(variant?.id || variant?._id || `variant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
  persistedId: String(variant?.id || variant?._id || ""),
  name: String(variant?.name || ""),
  price: variant?.price != null ? String(variant.price) : "",
  unit: String(variant?.unit || ""),
})

export default function ItemDetailsPage() {
  const navigate = useNavigate()
  const goBack = useRestaurantBackNavigation()
  const { id } = useParams()
  const location = useLocation()
  const isNewItem = id === "new"
  const groupId = location.state?.groupId
  const defaultCategory = location.state?.category || "Select category"
  const defaultCategoryId = location.state?.categoryId || ""
  const fileInputRef = useRef(null)

  // Initialize state with empty values - will be populated from API
  const [itemData, setItemData] = useState(null) // Store the full item data for saving
  const [itemName, setItemName] = useState("")
  const [category, setCategory] = useState(defaultCategory)
  const [selectedCategoryId, setSelectedCategoryId] = useState(defaultCategoryId)
  const [subCategory, setSubCategory] = useState("")
  const [servesInfo, setServesInfo] = useState("")
  const [itemSizeQuantity, setItemSizeQuantity] = useState("")
  const [itemSizeUnit, setItemSizeUnit] = useState("piece")
  const [itemDescription, setItemDescription] = useState("")
  const [foodType, setFoodType] = useState("Non-Veg")
  const [basePrice, setBasePrice] = useState("")
  const [variants, setVariants] = useState([])
  const [preparationTime, setPreparationTime] = useState("")
  // Order quantity limits for this item. Empty max = no cap.
  const [minOrderQuantity, setMinOrderQuantity] = useState("")
  const [maxOrderQuantity, setMaxOrderQuantity] = useState("")
  // Packaging charge is only editable here when admin has set packaging mode to
  // RESTAURANT (food fee settings); otherwise the platform charges it per order.
  const [packagingEnabled, setPackagingEnabled] = useState(false)
  const [packagingAmount, setPackagingAmount] = useState("")
  const [packagingConfig, setPackagingConfig] = useState({ isEnabled: false, mode: "ADMIN" })
  const [gst, setGst] = useState("5.0")
  const [isRecommended, setIsRecommended] = useState(false)
  const [isInStock, setIsInStock] = useState(true)
  const [weightPerServing, setWeightPerServing] = useState("")
  const [calorieCount, setCalorieCount] = useState("")
  const [proteinCount, setProteinCount] = useState("")
  const [carbohydrates, setCarbohydrates] = useState("")
  const [fatCount, setFatCount] = useState("")
  const [fibreCount, setFibreCount] = useState("")
  const [allergens, setAllergens] = useState("")
  const [showMoreNutrition, setShowMoreNutrition] = useState(false)
  const [selectedTags, setSelectedTags] = useState([])
  const [images, setImages] = useState([])
  const [imageFiles, setImageFiles] = useState(new Map()) // Track File objects by preview URL
  const [uploadingImages, setUploadingImages] = useState(false)
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false)
  const [isLibraryOpen, setIsLibraryOpen] = useState(false)
  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  const [imageToCrop, setImageToCrop] = useState(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const [isCropping, setIsCropping] = useState(false)
  const [touchStart, setTouchStart] = useState(null)
  const [touchEnd, setTouchEnd] = useState(null)
  const [direction, setDirection] = useState(0)
  const carouselRef = useRef(null)
  const [isCategoryPopupOpen, setIsCategoryPopupOpen] = useState(false)
  const [isServesPopupOpen, setIsServesPopupOpen] = useState(false)
  const [isItemSizePopupOpen, setIsItemSizePopupOpen] = useState(false)
  const [isGstPopupOpen, setIsGstPopupOpen] = useState(false)
  const [isTagsPopupOpen, setIsTagsPopupOpen] = useState(false)
  const [categories, setCategories] = useState([])
  const [loadingCategories, setLoadingCategories] = useState(true)
  const [loadingItem, setLoadingItem] = useState(false)
  const [existingItems, setExistingItems] = useState([])
  const [isItemNameDuplicate, setIsItemNameDuplicate] = useState(false)
  const [keyboardInset, setKeyboardInset] = useState(0)
  const [isPureVegRestaurant, setIsPureVegRestaurant] = useState(false)

  // Auto-suggestions states & cache
  const [suggestedImages, setSuggestedImages] = useState([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [errorSuggestions, setErrorSuggestions] = useState(false)
  const debounceTimerRef = useRef(null)
  const suggestionCacheRef = useRef({ queryKey: "", results: [] })

  // Auto-suggestions query logic with 450ms debounce and deduplication/cache
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    const trimmedName = itemName.trim().toLowerCase()
    const validCategory = category && category !== "Select category" ? category.trim().toLowerCase() : ""

    // Rule 3: Show suggestions ONLY IF name length >= 3 OR valid category is selected
    if (trimmedName.length < 3 && !validCategory) {
      setSuggestedImages([])
      setLoadingSuggestions(false)
      return
    }

    const queryKey = `${trimmedName}||${validCategory}`

    // Rule 7: Prevent duplicate calls for same query & cache last successful query
    if (queryKey === suggestionCacheRef.current.queryKey) {
      setSuggestedImages(suggestionCacheRef.current.results)
      setLoadingSuggestions(false)
      setErrorSuggestions(false)
      return
    }

    setLoadingSuggestions(true)
    setErrorSuggestions(false)

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const params = { limit: 6 }
        if (trimmedName.length >= 3) {
          params.search = itemName.trim()
        } else if (validCategory) {
          params.category = category.trim()
        }

        const response = await mediaAPI.getSharedMedia(params)

        if (response?.data?.success && Array.isArray(response?.data?.data?.items)) {
          const items = response.data.data.items
          // Cache successful result
          suggestionCacheRef.current = {
            queryKey,
            results: items
          }
          setSuggestedImages(items)
        } else {
          setSuggestedImages([])
        }
      } catch (err) {
        debugError("Error fetching suggestions:", err)
        setErrorSuggestions(true)
        // Rule 8: Silently hide suggestions section on API failure
        setSuggestedImages([])
      } finally {
        setLoadingSuggestions(false)
      }
    }, 450)

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [itemName, category])

  // Restore draft if exists
  useEffect(() => {
    const savedDraft = sessionStorage.getItem('item_form_draft')
    if (savedDraft) {
      try {
        const draft = JSON.parse(savedDraft)
        if (draft.itemName) setItemName(draft.itemName)
        if (draft.category) setCategory(draft.category)
        if (draft.selectedCategoryId) setSelectedCategoryId(draft.selectedCategoryId)
        if (draft.itemDescription) setItemDescription(draft.itemDescription)
        if (draft.foodType) setFoodType(draft.foodType)
        if (draft.basePrice) setBasePrice(draft.basePrice)
        if (draft.variants) setVariants(draft.variants)
        if (draft.preparationTime) setPreparationTime(draft.preparationTime)
        if (draft.images) {
          // A cropped photo that is not uploaded yet comes back with its file, so Save still uploads it.
          const files = new Map(draft.images.filter(isLocalUrl).map((uri) => [uri, draftFile({ uri })]).filter(([, file]) => file))
          setImageFiles(files)
          setImages(draft.images.filter((img) => !isLocalUrl(img) || files.has(img)))
        }

        // Clear draft after restoring
        sessionStorage.removeItem('item_form_draft')
      } catch (e) {
        debugError('Error parsing item draft:', e)
      }
    }
  }, [])

  const maxNameLength = 70
  const maxDescriptionLength = 1000
  const descriptionLength = itemDescription.length
  const minDescriptionLength = 5
  const nameLength = itemName.length
  const currentApprovalStatus = String(itemData?.approvalStatus || "").toLowerCase()
  const currentRejectionReason = String(itemData?.rejectionReason || "").trim()

  const populateFormFromItem = (item = {}) => {
    setItemData(item)

    setItemName(item.name || "")
    setCategory(item.category || item.categoryName || defaultCategory)
    setSelectedCategoryId(item.categoryId || "")
    setSubCategory(item.subCategory || item.category || item.categoryName || "Starters")
    setServesInfo(item.servesInfo || "")
    setItemSizeQuantity(item.itemSizeQuantity || "")
    setItemSizeUnit(item.itemSizeUnit || "piece")
    setItemDescription(item.description || "")
    setFoodType(item.foodType === "Veg" ? "Veg" : "Non-Veg")
    const itemVariants = getFoodVariants(item)
    setVariants(itemVariants.map(createVariantDraft))
    setBasePrice(itemVariants.length === 0 ? item.price?.toString() || "" : "")
    setPreparationTime(item.preparationTime || "")
    setMinOrderQuantity(
      Number(item.minOrderQuantity) > 1 ? String(item.minOrderQuantity) : "",
    )
    setMaxOrderQuantity(
      Number(item.maxOrderQuantity) > 0 ? String(item.maxOrderQuantity) : "",
    )
    setPackagingEnabled(item.packagingCharge?.isEnabled === true)
    setPackagingAmount(
      Number(item.packagingCharge?.amount) > 0 ? String(item.packagingCharge.amount) : "",
    )
    setGst(item.gst?.toString() || "5.0")
    setIsRecommended(item.isRecommended || false)
    setIsInStock(item.isAvailable !== false)
    setSelectedTags(item.tags || [])

    const existingImages = Array.isArray(item.images) && item.images.length > 0
      ? item.images.filter(Boolean)
      : (item.image ? [item.image] : [])
    setImages(existingImages)

    setWeightPerServing("")
    setCalorieCount("")
    setProteinCount("")
    setCarbohydrates("")
    setFatCount("")
    setFibreCount("")
    setAllergens("")

    if (item.nutrition && Array.isArray(item.nutrition)) {
      item.nutrition.forEach(nut => {
        if (typeof nut === 'string') {
          if (nut.includes('Weight per serving')) {
            const match = nut.match(/(\d+)\s*grams?/i)
            if (match) setWeightPerServing(match[1])
          } else if (nut.includes('Calorie count')) {
            const match = nut.match(/(\d+)\s*Kcal/i)
            if (match) setCalorieCount(match[1])
          } else if (nut.includes('Protein count')) {
            const match = nut.match(/(\d+)\s*mg/i)
            if (match) setProteinCount(match[1])
          } else if (nut.includes('Carbohydrates')) {
            const match = nut.match(/(\d+)\s*mg/i)
            if (match) setCarbohydrates(match[1])
          } else if (nut.includes('Fat count')) {
            const match = nut.match(/(\d+)\s*mg/i)
            if (match) setFatCount(match[1])
          } else if (nut.includes('Fibre count')) {
            const match = nut.match(/(\d+)\s*mg/i)
            if (match) setFibreCount(match[1])
          }
        }
      })
    }

    if (item.allergies && Array.isArray(item.allergies) && item.allergies.length > 0) {
      setAllergens(item.allergies.join(", "))
    }
  }

  // Fetch item data from menu API when editing, and build a flat list of the
  // restaurant's existing item names (for typeahead + duplicate detection).
  // Fetched once on mount - no repeat calls while the user types the name.
  useEffect(() => {
    const flattenMenuItems = (sections = []) => {
      const flat = []
      sections.forEach((section) => {
        (section.items || []).forEach((item) => flat.push(item))
        ;(section.subsections || []).forEach((subsection) => {
          (subsection.items || []).forEach((item) => flat.push(item))
        })
      })
      return flat
    }

    const fetchItemData = async () => {
      if (location.state?.item) {
        populateFormFromItem(location.state.item)
      }

      try {
        if (!isNewItem && id) setLoadingItem(true)
        const menuResponse = await restaurantAPI.getMenu()
        const menu = menuResponse.data?.data?.menu
        const sections = menu?.sections || []
        const flatItems = flattenMenuItems(sections)
        setExistingItems(flatItems)

        if (!isNewItem && id) {
          const searchId = String(id).trim()
          const foundItem = flatItems.find((i) => {
            const itemId = String(i.id || i._id || '').trim()
            return itemId === searchId || itemId === id
          })

          if (foundItem) {
            populateFormFromItem(foundItem)
          } else {
            toast.error("Item not found")
          }
        }
      } catch (error) {
        debugError('Error fetching item data:', error)
        if (!isNewItem && id) toast.error("Failed to load item data")
      } finally {
        if (!isNewItem && id) setLoadingItem(false)
      }
    }

    fetchItemData()
  }, [id, isNewItem, location.state, defaultCategory])

  // Whether packaging charges are the restaurant's to set (admin decides this).
  useEffect(() => {
    const fetchPackagingConfig = async () => {
      try {
        const response = await restaurantAPI.getPackagingConfig()
        const charge = response?.data?.data?.packagingCharge
        setPackagingConfig({
          isEnabled: charge?.isEnabled === true,
          mode: charge?.mode === "RESTAURANT" ? "RESTAURANT" : "ADMIN",
        })
      } catch (error) {
        debugError("Error fetching packaging config:", error)
      }
    }

    fetchPackagingConfig()
  }, [])

  // Fetch categories from restaurant-specific API
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setLoadingCategories(true)
        const response = await restaurantAPI.getCategories()
        if (response.data.success && response.data.data.categories) {
          // Format categories for the UI - flat list, no subcategories
          const formattedCategories = response.data.data.categories.map(cat => ({
            id: cat._id || cat.id,
            name: cat.name,
            foodTypeScope: cat.foodTypeScope || "Both",
          }))

          debugLog('Formatted restaurant categories:', formattedCategories)
          setCategories(formattedCategories)
          if (!selectedCategoryId && formattedCategories.length > 0) {
            const preferredName = String(category || defaultCategory || "").trim()
            const matchedByName = formattedCategories.find((cat) => cat.name === preferredName)
            const nextCategory = matchedByName || (isNewItem ? formattedCategories[0] : null)
            if (nextCategory) {
              setSelectedCategoryId(nextCategory.id)
              setCategory(nextCategory.name)
            }
          }
        } else {
          // If no categories exist, show empty array (user can add categories)
          setCategories([])
        }
      } catch (error) {
        debugError('Error fetching restaurant categories:', error)
        // Show empty array on error - user can add categories
        setCategories([])
      } finally {
        setLoadingCategories(false)
      }
    }

    fetchCategories()
  }, [category, defaultCategory, defaultCategoryId, isNewItem, selectedCategoryId])

  // Keep focused form fields visible above mobile keyboard
  useEffect(() => {
    const ensureFieldVisible = (target) => {
      if (!target) return
      const isFormField = target.matches?.('input, textarea, select, [contenteditable="true"]')
      if (!isFormField) return

      window.setTimeout(() => {
        scrollIntoView(target, { behavior: "smooth", block: "center", inline: "nearest" })
      }, 120)
    }

    const handleFocusIn = (event) => {
      ensureFieldVisible(event.target)
    }

    document.addEventListener("focusin", handleFocusIn, true)
    return () => {
      document.removeEventListener("focusin", handleFocusIn, true)
    }
  }, [])

  // Fetch restaurant profile to check for Pure Veg status
  useEffect(() => {
    let isMounted = true
    const fetchRestaurantProfile = async () => {
      try {
        const response = await restaurantAPI.getCurrentRestaurant()
        const profile =
          response?.data?.data?.restaurant ||
          response?.data?.restaurant ||
          response?.data?.data ||
          null
        if (!isMounted) return
        const pureVeg = profile?.pureVegRestaurant === true
        setIsPureVegRestaurant(pureVeg)
        if (pureVeg) {
          setFoodType("Veg")
        }
      } catch (error) {
        debugWarn("Failed to load restaurant profile:", error)
      }
    }

    fetchRestaurantProfile()
    return () => {
      isMounted = false
    }
  }, [])

  // Track virtual keyboard height and push footer above keyboard
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    const updateKeyboardInset = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      setKeyboardInset(inset > 60 ? inset : 0)
    }

    viewport.addEventListener("resize", updateKeyboardInset)
    viewport.addEventListener("scroll", updateKeyboardInset)
    updateKeyboardInset()

    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset)
      viewport.removeEventListener("scroll", updateKeyboardInset)
    }
  }, [])

  // Serves info options
  const servesOptions = [
    "Serves eg. 1-2 people",
    "Serves eg. 2-3 people",
    "Serves eg. 3-4 people",
    "Serves eg. 4-5 people",
    "Serves eg. 5-6 people",
  ]

  // Item size unit options
  const itemSizeUnits = [
    "slices",
    "kg",
    "litre",
    "ml",
    "serves",
    "cms",
    "piece"
  ]

  // Item tags organized by categories
  const itemTagsCategories = [
    {
      category: "Speciality",
      tags: ["Freshly Frosted", "Pre Frosted", "Chef's Special"]
    },
    {
      category: "Spice Level",
      tags: ["Medium Spicy", "Very Spicy"]
    },
    {
      category: "Miscellaneous",
      tags: ["Gluten Free", "Sugar Free", "Jain"]
    },
    {
      category: "Dietary Restrictions",
      tags: ["Vegan"]
    }
  ]

  const handleSelectLibraryImage = (selectedMedia) => {
    setImages([selectedMedia.url]);
    setImageFiles(new Map());
    setIsLibraryOpen(false);
    toast.success("Image selected from library");
  };

  const handleSelectSuggestedImage = (url) => {
    setImages([url]);
    setImageFiles(new Map());
    toast.success("Image selected from suggestions");
  };

  const handleImageAdd = (file) => {
    if (!file) return

    const reader = new FileReader()
    reader.addEventListener("load", () => {
      setImageToCrop(reader.result)
      setIsCropping(true)
    })
    reader.readAsDataURL(file)

    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const onCropComplete = (croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels)
  }

  const handleCropSave = async () => {
    try {
      const imageFile = await cropFile(imageToCrop, croppedAreaPixels)

      // Compress the image
      const compressedImage = await compressImage(imageFile)

      // Multiple-image mode: append the cropped preview URL -> Single-image mode: replace
      const previewUrl = objectUrl(compressedImage)

      setImageFiles(() => {
        const next = new Map()
        next.set(previewUrl, compressedImage)
        return next
      })

      setImages([previewUrl])
      setCurrentImageIndex(0)

      setIsCropping(false)
      setImageToCrop(null)
    } catch (e) {
      debugError('Error cropping image:', e)
      toast.error('Failed to crop image')
    }
  }

  const handleCameraClick = () => {
    if (isFlutterBridgeAvailable()) {
      setIsPhotoPickerOpen(true)
    } else {
      fileInputRef.current?.click()
    }
  }

  const handleImageDelete = async (index) => {
    if (index < 0 || index >= images.length) return

    // Confirm deletion
    if (!(await confirmAsync('Are you sure you want to delete this image?'))) {
      return
    }

    const imageToDelete = images[index]
    const newImages = images.filter((_, i) => i !== index)
    const newImageFilesMap = new Map(imageFiles)

    // Remove the file mapping and revoke the blob URL if it's a preview (new upload)
    if (imageToDelete && isLocalUrl(imageToDelete)) {
      newImageFilesMap.delete(imageToDelete)
      revokeUrl(imageToDelete)
      debugLog('Deleted preview image (blob URL):', imageToDelete)
    } else if (imageToDelete && (imageToDelete.startsWith('http://') || imageToDelete.startsWith('https://'))) {
      // For already uploaded images, we need to remove from imageFiles map if it exists
      // Find and remove the file entry if it exists
      for (const [previewUrl, file] of newImageFilesMap.entries()) {
        // This shouldn't happen for HTTP URLs, but just in case
        if (previewUrl === imageToDelete) {
          newImageFilesMap.delete(previewUrl)
          revokeUrl(previewUrl)
        }
      }
      debugLog('Deleted uploaded image (HTTP URL):', imageToDelete)
    }

    setImages(newImages)
    setImageFiles(newImageFilesMap)

    // Adjust current image index after deletion
    if (newImages.length === 0) {
      setCurrentImageIndex(0)
    } else if (currentImageIndex >= newImages.length) {
      setCurrentImageIndex(newImages.length - 1)
    } else if (currentImageIndex > index) {
      // If we deleted an image before the current one, no need to change index
      // If we deleted the current one or after, index stays the same (shows next image)
    }

    toast.success('Image deleted successfully')
    debugLog(`Image deleted. Remaining images: ${newImages.length}`)
  }

  // Swipe handlers
  const minSwipeDistance = 50

  const onTouchStart = (e) => {
    setTouchEnd(null)
    setTouchStart(e.targetTouches[0].clientX)
  }

  const onTouchMove = (e) => {
    setTouchEnd(e.targetTouches[0].clientX)
  }

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return

    const distance = touchStart - touchEnd
    const isLeftSwipe = distance > minSwipeDistance
    const isRightSwipe = distance < -minSwipeDistance

    if (isLeftSwipe && images.length > 0) {
      setDirection(1)
      setCurrentImageIndex((prev) => (prev + 1) % images.length)
    }
    if (isRightSwipe && images.length > 0) {
      setDirection(-1)
      setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length)
    }
  }

  const goToNext = () => {
    setDirection(1)
    setCurrentImageIndex((prev) => (prev + 1) % images.length)
  }

  const goToPrevious = () => {
    setDirection(-1)
    setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length)
  }

  const handleCategorySelect = (catId, subCat) => {
    const selectedCategory = categories.find(c => c.id === catId)
    setSelectedCategoryId(selectedCategory?.id || "")
    setCategory(selectedCategory?.name || "")
    setSubCategory(subCat)

    const isOrphanedInactive = !itemData?.categoryId && itemData?.isAvailable === false
    if (isOrphanedInactive && catId) {
      setIsInStock(true)
    }

    setIsCategoryPopupOpen(false)
  }

  const handleServesSelect = (option) => {
    setServesInfo(option)
    setIsServesPopupOpen(false)
  }

  const handleItemSizeUnitSelect = (unit) => {
    setItemSizeUnit(unit)
    setIsItemSizePopupOpen(false)
  }

  const handleGstSelect = (gstValue) => {
    setGst(gstValue)
    setIsGstPopupOpen(false)
  }

  const handleTagToggle = (tag) => {
    setSelectedTags(prev =>
      prev.includes(tag)
        ? prev.filter(t => t !== tag)
        : [...prev, tag]
    )
  }

  const handleSave = async () => {
    if (!itemName.trim()) {
      toast.error("Please enter an item name")
      return
    }
    if (isItemNameDuplicate) {
      toast.error("An item with this name already exists in your menu")
      return
    }

    try {
      setUploadingImages(true)

      // Upload new images to Cloudinary
      const uploadedImageUrls = []

      // Separate existing URLs (already uploaded) from new files (blob URLs)
      const existingImageUrls = images.filter(img =>
        typeof img === 'string' &&
        (img.startsWith('http://') || img.startsWith('https://')) &&
        !isLocalUrl(img)
      )

      debugLog('Images state:', images)
      debugLog('Existing image URLs (already uploaded):', existingImageUrls)
      debugLog('Image files map:', imageFiles)

      // Upload new File objects to Cloudinary (files that are blob URLs)
      const filesToUpload = []
      images.forEach(img => {
        if (img && isLocalUrl(img) && imageFiles.has(img)) {
          filesToUpload.push(imageFiles.get(img))
        }
      })
      debugLog('Files to upload:', filesToUpload.length, filesToUpload)

      if (filesToUpload.length > 0) {
        toast.info(`Uploading ${filesToUpload.length} image(s)...`)
        for (let i = 0; i < filesToUpload.length; i++) {
          const file = filesToUpload[i]
          try {
            debugLog(`Uploading image ${i + 1}/${filesToUpload.length}:`, file.name)
            let uploadResponse
            try {
              uploadResponse = await uploadAPI.uploadMedia(file, {
                folder: 'appzeto/restaurant/menu-items'
              })
            } catch (folderUploadError) {
              // Fallback: retry without folder in case provider/account rejects custom folder.
              debugWarn(`Retrying upload without folder for ${file.name}:`, folderUploadError)
              uploadResponse = await uploadAPI.uploadMedia(file)
            }
            const imageUrl = uploadResponse?.data?.data?.url || uploadResponse?.data?.url
            if (imageUrl) {
              uploadedImageUrls.push(imageUrl)
              debugLog(`Successfully uploaded image ${i + 1}:`, imageUrl)
            } else {
              debugError('Upload response:', uploadResponse)
              throw new Error("Failed to get uploaded image URL")
            }
          } catch (uploadError) {
            debugError(`Error uploading image ${i + 1} (${file.name}):`, uploadError)
            toast.error(getUploadErrorMessage(uploadError, file.name))
            setUploadingImages(false)
            return
          }
        }
      }

      // Multiple-image mode: keep all URLs
      const allImageUrls = [
        ...existingImageUrls,
        ...uploadedImageUrls
      ].filter((url, index, self) =>
        url &&
        typeof url === 'string' &&
        url.trim() !== '' &&
        self.indexOf(url) === index
      )

      // Debug: Log image URLs
      debugLog('=== IMAGE UPLOAD SUMMARY ===')
      debugLog('Existing image URLs:', existingImageUrls.length, existingImageUrls)
      debugLog('Newly uploaded URLs:', uploadedImageUrls.length, uploadedImageUrls)
      debugLog('Total image URLs to save:', allImageUrls.length, allImageUrls)
      debugLog('==========================')

      // Resolve categoryId from fetched categories (so FoodItem stores categoryId efficiently).
      const matchedCategory = Array.isArray(categories)
        ? categories.find((c) => String(c?.id || "") === String(selectedCategoryId || ""))
        : null
      const categoryId = matchedCategory?.id || matchedCategory?._id || null
      const categoryName = matchedCategory?.name || category || ""

      if (!categoryId) {
        toast.error("Please select an approved category first")
        setIsCategoryPopupOpen(true)
        setUploadingImages(false)
        return
      }

      if (
        matchedCategory?.foodTypeScope &&
        matchedCategory.foodTypeScope !== "Both" &&
        matchedCategory.foodTypeScope !== foodType
      ) {
        toast.error(`This ${matchedCategory.foodTypeScope} category cannot accept ${foodType} food`)
        setUploadingImages(false)
        return
      }

      const normalizedVariants = variants
        .map((variant) => ({
          persistedId: String(variant.persistedId || "").trim(),
          name: String(variant.name || "").trim(),
          price: Number(variant.price),
          unit: String(variant.unit || "").trim(),
        }))
        .filter((variant) => variant.name || variant.persistedId || variant.price)

      if (normalizedVariants.some((variant) => !variant.name)) {
        toast.error("Each variant must have a name")
        setUploadingImages(false)
        return
      }

      if (normalizedVariants.some((variant) => !Number.isFinite(variant.price) || variant.price <= 0)) {
        toast.error("Each variant price must be greater than 0")
        setUploadingImages(false)
        return
      }

      const hasVariants = normalizedVariants.length > 0
      const parsedBasePrice = Number(basePrice)
      if (!hasVariants && (!Number.isFinite(parsedBasePrice) || parsedBasePrice < 0)) {
        toast.error("Please enter a valid base price")
        setUploadingImages(false)
        return
      }

      // Order quantity limits. Blank min = 1, blank max = no cap.
      const parsedMinQty = minOrderQuantity === "" ? 1 : Number(minOrderQuantity)
      const parsedMaxQty = maxOrderQuantity === "" ? 0 : Number(maxOrderQuantity)
      if (!Number.isInteger(parsedMinQty) || parsedMinQty < 1 || parsedMinQty > 99) {
        toast.error("Minimum order quantity must be a whole number between 1 and 99")
        setUploadingImages(false)
        return
      }
      if (!Number.isInteger(parsedMaxQty) || parsedMaxQty < 0 || parsedMaxQty > 99) {
        toast.error("Maximum order quantity must be a whole number between 0 and 99")
        setUploadingImages(false)
        return
      }
      if (parsedMaxQty > 0 && parsedMaxQty < parsedMinQty) {
        toast.error("Maximum order quantity cannot be less than the minimum")
        setUploadingImages(false)
        return
      }

      const showPackagingField =
        packagingConfig.isEnabled && packagingConfig.mode === "RESTAURANT"
      const parsedPackagingAmount = Number(packagingAmount)
      if (showPackagingField && packagingEnabled) {
        if (!Number.isFinite(parsedPackagingAmount) || parsedPackagingAmount <= 0) {
          toast.error("Enter a packaging charge for this item, or turn the charge off")
          setUploadingImages(false)
          return
        }
      }
      // Omitted entirely when admin owns packaging charges, so editing an item in
      // ADMIN mode never wipes a charge the restaurant configured earlier.
      const packagingChargePayload = showPackagingField
        ? {
            packagingCharge: {
              isEnabled: packagingEnabled,
              amount:
                Number.isFinite(parsedPackagingAmount) && parsedPackagingAmount > 0
                  ? parsedPackagingAmount
                  : 0,
            },
          }
        : {}

      const variantPayload = normalizedVariants.map((variant) => ({
        ...(variant.persistedId ? { _id: variant.persistedId } : {}),
        name: variant.name,
        price: variant.price,
        otherPrice: 0,
        unit: variant.unit,
      }))

      // Create/update FoodItem in DB (single call per explicit Save; no autosave spam)
      let itemId
      if (isNewItem) {
        const createRes = await restaurantAPI.createFood({
          name: itemName.trim(),
          description: itemDescription.trim(),
          price: parsedBasePrice,
          otherPrice: 0,
          variants: variantPayload,
          image: allImageUrls.length > 0 ? allImageUrls[0] : "",
          images: allImageUrls,
          foodType: foodType,
          isAvailable: isInStock,
          preparationTime: preparationTime || "",
          minOrderQuantity: parsedMinQty,
          maxOrderQuantity: parsedMaxQty,
          ...packagingChargePayload,
          categoryId: categoryId || undefined,
          categoryName,
        })
        const created = createRes?.data?.data?.food || createRes?.data?.food
        itemId = String(created?._id || created?.id || "")
        if (!itemId) {
          throw new Error("Failed to create item in database")
        }
      } else {
        itemId = String(itemData?.id || id || "")
        if (!itemId) {
          throw new Error("Invalid item id")
        }
        await restaurantAPI.updateFood(itemId, {
          name: itemName.trim(),
          description: itemDescription.trim(),
          price: parsedBasePrice,
          otherPrice: 0,
          variants: variantPayload,
          image: allImageUrls.length > 0 ? allImageUrls[0] : "",
          images: allImageUrls,
          foodType: foodType,
          isAvailable: isInStock,
          preparationTime: preparationTime || "",
          minOrderQuantity: parsedMinQty,
          maxOrderQuantity: parsedMaxQty,
          ...packagingChargePayload,
          categoryId: categoryId || undefined,
          categoryName,
        })
      }

      try {
        const nextRecommendedMap = (() => {
          if (typeof window === "undefined") return null
          const raw = window.localStorage.getItem(INVENTORY_RECOMMENDED_KEY)
          const parsed = raw ? JSON.parse(raw) : {}
          const safeMap = parsed && typeof parsed === "object" ? parsed : {}
          return {
            ...safeMap,
            [String(itemId)]: Boolean(isRecommended),
          }
        })()

        if (nextRecommendedMap && typeof window !== "undefined") {
          window.localStorage.setItem(
            INVENTORY_RECOMMENDED_KEY,
            JSON.stringify(nextRecommendedMap),
          )
        }
      } catch (recommendedError) {
        debugWarn("Failed to persist recommended state after save:", recommendedError)
      }

      const imageCount = allImageUrls.length
      toast.success(
        isNewItem
          ? `Item created successfully with ${imageCount} image(s)`
          : `Item updated and sent for approval again with ${imageCount} image(s)`
      )
      await new Promise((resolve) => setTimeout(resolve, 200))
      navigate("/food/restaurant/inventory", { replace: true })
      window.dispatchEvent(new CustomEvent('foodsChanged'))
    } catch (error) {
      debugError('Error saving menu:', error)
      if (error.code === 'ERR_NETWORK') {
        toast.error('Network error. Please check if backend server is running and try again.')
      } else {
        toast.error(error.response?.data?.message || error.message || "Failed to save item. Please try again.")
      }
    } finally {
      setUploadingImages(false)
    }
  }

  const handleVariantChange = (localId, field, value) => {
    setVariants((prev) =>
      prev.map((variant) =>
        variant.localId === localId ? { ...variant, [field]: value } : variant,
      ),
    )
  }

  const handleAddVariant = () => {
    setVariants((prev) => [...prev, createVariantDraft()])
  }

  const handleRemoveVariant = (localId) => {
    setVariants((prev) => prev.filter((variant) => variant.localId !== localId))
  }

  const handleDelete = () => {
    // Delete logic here
    debugLog("Deleting item:", id)
    goBack()
  }

  if (loadingItem) {
    return (
      <RestaurantPageShell hideHeader maxWidth="5xl" contentClassName="flex flex-col items-center justify-center min-h-[50vh]">
        <Loader2 className="w-10 h-10 animate-spin text-gray-950" />
        <P className="text-sm font-medium text-gray-500 mt-3 animate-pulse">Loading item details...</P>
      </RestaurantPageShell>
    )
  }

  return (
    <RestaurantPageShell
      title="Item details"
      onBack={goBack}
      flush
      maxWidth="5xl"
      contentClassName="flex flex-col min-h-0 overflow-hidden"
    >

      {/* Content */}
      <Div className="flex-1 overflow-y-auto" style={{ paddingBottom: `${96 + keyboardInset}px` }}>
       <Div className="max-w-5xl mx-auto w-full">
        {!isNewItem && currentApprovalStatus === "rejected" && currentRejectionReason ? (
          <Div className="px-4 pt-4">
            <Div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
              <P className="text-sm font-semibold text-red-700">Approval rejected</P>
              <P className="mt-1 text-sm leading-5 text-red-600">Reason: {currentRejectionReason}</P>
              <P className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-red-500">
                Update the dish and save to send it for approval again
              </P>
            </Div>
          </Div>
        ) : null}

        <Div className="">
        <Div className="">
        {/* Image Carousel */}
        <Div className="relative bg-white">
          {images.length > 0 ? (
            <Div className="relative w-full h-80 overflow-hidden bg-gray-100">
              {/* Image container with swipe support */}
              <Div
                ref={carouselRef}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
                className="relative w-full h-full"
              >
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.div
                    key={currentImageIndex}
                    custom={direction}
                    initial={{ opacity: 0, x: direction > 0 ? 300 : -300 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction > 0 ? -300 : 300 }}
                    transition={{ duration: 0.3, ease: "easeInOut" }}
                    className="absolute inset-0"
                  >
                    {images[currentImageIndex] ? (
                      <Img
                        src={images[currentImageIndex]}
                        alt={`${itemName} - Image ${currentImageIndex + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </motion.div>
                </AnimatePresence>

                {/* Navigation arrows */}
                {images.length > 1 && (
                  <>
                    <Button
                      onClick={goToPrevious}
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-lg transition-all z-10"
                    >
                      <ChevronLeft className="w-5 h-5 text-gray-900" />
                    </Button>
                    <Button
                      onClick={goToNext}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-lg transition-all z-10"
                    >
                      <ChevronRight className="w-5 h-5 text-gray-900" />
                    </Button>
                  </>
                )}

                {/* Delete image button */}
                <Button
                  onClick={() => handleImageDelete(currentImageIndex)}
                  className="absolute top-4 right-4 w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-lg transition-all z-10"
                >
                  <Trash2 className="w-5 h-5 text-gray-900" />
                </Button>

                {/* Image counter */}
                {images.length > 1 && (
                  <Div className="absolute top-4 left-4 bg-black/60 backdrop-blur-sm px-3 py-1.5 rounded-full z-10">
                    <Span className="text-white text-xs font-medium">
                      {currentImageIndex + 1} / {images.length}
                    </Span>
                  </Div>
                )}
              </Div>

              {/* Carousel dots */}
              {images.length > 1 && (
                <Div className="flex items-center justify-center gap-2 py-4 bg-white">
                  {images.map((_, index) => (
                    <Button
                      key={index}
                      onClick={() => {
                        setDirection(index > currentImageIndex ? 1 : -1)
                        setCurrentImageIndex(index)
                      }}
                      className={`transition-all duration-300 rounded-full ${index === currentImageIndex
                        ? "w-8 h-2 bg-gray-900"
                        : "w-2 h-2 bg-gray-300"
                        }`}
                    />
                  ))}
                </Div>
              )}
            </Div>
          ) : (
            <Div className="relative w-full h-80 bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center">
              <Div className="text-center">
                <Div className="w-20 h-20 bg-white/80 rounded-full flex items-center justify-center mx-auto mb-3 shadow-lg">
                  <Camera className="w-10 h-10 text-gray-400" />
                </Div>
                <P className="text-sm font-medium text-gray-600">No images added yet</P>
                <P className="text-xs text-gray-500 mt-1">Tap the button below to add images</P>
              </Div>
            </Div>
          )}

          {/* Add image button - redesigned */}
          <Div className="px-4 py-4 bg-white border-t border-gray-100">
            <Input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImageAdd(e.target.files?.[0])}
              className="hidden"
            />
            <Button
              onClick={handleCameraClick}
              className="w-full flex items-center justify-center gap-2.5 px-6 py-3.5 bg-orange-500 text-white rounded-xl text-sm font-semibold cursor-pointer transition-all shadow-md active:scale-95"
            >
              <Div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
                <Plus className="w-4 h-4" />
              </Div>
              <Span>{images.length > 0 ? "Replace Image" : "Add Image"}</Span>
            </Button>
            <Button
              type="button"
              onClick={() => setIsLibraryOpen(true)}
              className="w-full mt-3 flex items-center justify-center gap-2.5 px-6 py-3.5 bg-white border border-gray-300 text-gray-800 rounded-xl text-sm font-semibold cursor-pointer transition-all shadow-sm active:scale-95"
            >
              <Div className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center">
                <Plus className="w-4 h-4 text-gray-600" />
              </Div>
              <Span>{images.length > 0 ? "Replace from Library" : "Choose from Library"}</Span>
            </Button>
          </Div>
        </Div>

        {/* Suggested Images Section */}
        {(loadingSuggestions || (suggestedImages && suggestedImages.length > 0)) && (
          <Div className="px-4 py-3 bg-white border-t border-b border-gray-100 flex flex-col gap-2">
            <Div className="flex items-center justify-between">
              <Span className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Suggested Images
              </Span>
              {loadingSuggestions && (
                <Span className="text-[11px] text-gray-400 animate-pulse">
                  Finding matching images...
                </Span>
              )}
            </Div>
            {!loadingSuggestions && suggestedImages && suggestedImages.length > 0 && (
              <Div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
                {suggestedImages.slice(0, 6).map((item) => (
                  <Button
                    key={item._id}
                    type="button"
                    onClick={() => handleSelectSuggestedImage(item.url)}
                    className="relative flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border border-gray-200 active:scale-95 transition-all focus:outline-none"
                  >
                    <Img
                      src={item.thumbnailUrl || item.url}
                      alt="Suggested food template"
                      className="w-full h-full object-cover"
                    />
                  </Button>
                ))}
              </Div>
            )}
          </Div>
        )}
        </Div>

        {/* Form Fields */}
        <Div className="p-4 space-y-3">
          {/* Category Selector */}
          <Div>
            <Label className="block text-sm font-medium text-gray-900 mb-2">
              Category
            </Label>
            <Button
              onClick={() => setIsCategoryPopupOpen(true)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg text-left flex items-center justify-between bg-white transition-colors"
            >
              <Span className="text-sm text-gray-900">
                {category || "Select category"}
              </Span>
              <ChevronDown className="w-5 h-5 text-gray-500" />
            </Button>
          </Div>

          {/* Item Name */}
          <Div>
            <Label className="block text-sm font-medium text-gray-900 mb-2">
              Item name
            </Label>
            <NameSuggestionField
              value={itemName}
              onChange={setItemName}
              items={existingItems}
              excludeId={!isNewItem ? id : undefined}
              entityLabel="item"
              maxLength={maxNameLength}
              placeholder="Enter item name"
              inputClassName="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
              onDuplicateChange={setIsItemNameDuplicate}
              rightSlot={
                <Button className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full">
                  <EditIcon className="w-4 h-4 text-gray-500" />
                </Button>
              }
            />
            <Div className="text-right mt-1">
              <Span className="text-xs text-gray-500">
                {nameLength} / {maxNameLength}
              </Span>
            </Div>
          </Div>

          {/* Item Description */}
          <Div>
            <Label className="block text-sm font-medium text-gray-900 mb-2">
              Item description
            </Label>
            <Div className="relative">
              <Textarea
                value={itemDescription}
                onChange={(e) => setItemDescription(e.target.value)}
                maxLength={maxDescriptionLength}
                rows={4}
                placeholder="Eg: Yummy veg paneer burger with a soft patty, veggies, cheese, and special sauce"
                className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent resize-none"
              />
              <Button className="absolute right-3 top-3 p-1 rounded-full">
                <EditIcon className="w-4 h-4 text-gray-500" />
              </Button>
            </Div>
            <Div className="flex items-center justify-between mt-1">
              <Span className={`text-xs ${descriptionLength < minDescriptionLength ? "text-red-500" : "text-gray-500"}`}>
                {descriptionLength < minDescriptionLength ? "Min 5 characters required" : ""}
              </Span>
              <Span className="text-xs text-gray-500">
                {descriptionLength} / {maxDescriptionLength}
              </Span>
            </Div>
            {/* Dietary Options */}
            <Div className="flex gap-2 mt-3">
              <Button
                onClick={() => setFoodType("Veg")}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${foodType === "Veg"
                  ? "border-green-600 border-2 text-green-600"
                  : "bg-gray-100 text-gray-700"
                  }`}
              >
                {foodType === "Veg" && <Check className="w-4 h-4" />}
                <Span>Veg</Span>
              </Button>
              {!isPureVegRestaurant && (
                <Button
                  onClick={() => setFoodType("Non-Veg")}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${foodType === "Non-Veg"
                    ? "border-red-600 border-2 text-red-600"
                    : "bg-gray-100 text-gray-700"
                    }`}
                >
                  {foodType === "Non-Veg" && <Check className="w-4 h-4" />}
                  <Span>Non-Veg</Span>
                </Button>
              )}
            </Div>
          </Div>

          {/* Item Price */}
          <Div>
            <Label className="block text-sm font-medium text-gray-900 mb-2">
              Item price
            </Label>
            <Div className="space-y-3">
              {variants.length === 0 ? (
                  <Div className="grid grid-cols-1 gap-4">
                    <Div className="relative">
                      <Label className="block text-xs text-gray-600 mb-1">Selling price</Label>
                      <Div className="relative">
                        <Input
                          type="text"
                          value={basePrice}
                          onChange={(e) => {
                            const value = e.target.value.replace(/[\u20B9\s,]/g, '').replace(/[^0-9.]/g, '')
                            const parts = value.split('.')
                            const cleanedValue = parts.length > 2
                              ? parts[0] + '.' + parts.slice(1).join('')
                              : value
                            setBasePrice(cleanedValue)
                          }}
                          onFocus={(e) => {
                            if (e.target.value.startsWith('\u20B9')) {
                              e.target.value = e.target.value.replace(/[\u20B9\s]+/g, '')
                            }
                          }}
                          placeholder="Enter price"
                          className="w-full pl-8 pr-12 py-3 border border-gray-300 rounded-lg text-sm text-gray-900 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        />
                        <Span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-600">{"\u20B9"}</Span>
                      </Div>
                      <P className="mt-1.5 text-[11px] text-gray-500">
                        Other Price markup is configured in Admin → Pricing Management.
                      </P>
                    </Div>
                  </Div>
              ) : (
                <Div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
                  Customers will see the lowest variant price first.
                </Div>
              )}

              <Div className="rounded-xl border border-gray-200 bg-white p-3 space-y-3">
                <Div className="flex items-center justify-between gap-3">
                  <Div>
                    <P className="text-sm font-medium text-gray-900">Variants</P>
                    <P className="text-xs text-gray-500">Optional. Add multiple names and prices like Half, Full, Small, Large.</P>
                  </Div>
                  <Button
                    type="button"
                    onClick={handleAddVariant}
                    className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add variant
                  </Button>
                </Div>

                {variants.length > 0 ? (
                  <Div className="space-y-3">
                    {variants.map((variant, index) => (
                      <Div key={variant.localId} className="grid grid-cols-[1fr_auto] gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                        <Div className="grid grid-cols-1 gap-3">
                          <Div>
                            <Label className="block text-xs text-gray-600 mb-1">Variant name</Label>
                            <Input
                              type="text"
                              value={variant.name}
                              onChange={(e) => handleVariantChange(variant.localId, "name", e.target.value)}
                              placeholder={index === 0 ? "Full" : "Half"}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                            />
                          </Div>
                          <Div>
                            <Label className="block text-xs text-gray-600 mb-1">Selling price</Label>
                            <Div className="relative">
                              <Input
                                type="text"
                                value={variant.price}
                                onChange={(e) => {
                                  const value = e.target.value.replace(/[\u20B9\s,]/g, '').replace(/[^0-9.]/g, '')
                                  const parts = value.split('.')
                                  const cleanedValue = parts.length > 2
                                    ? parts[0] + '.' + parts.slice(1).join('')
                                    : value
                                  handleVariantChange(variant.localId, "price", cleanedValue)
                                }}
                                placeholder="Price"
                                className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                              />
                              <Span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-600">{"\u20B9"}</Span>
                            </Div>
                          </Div>
                          <Div>
                            <Label className="block text-xs text-gray-600 mb-1">Unit</Label>
                            <Select
                              value={variant.unit}
                              onChange={(e) => handleVariantChange(variant.localId, "unit", e.target.value)}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent appearance-none"
                            >
                              <Option value="">Select unit</Option>
                              <Option value="piece">Piece</Option>
                              <Option value="plate">Plate</Option>
                              <Option value="portion">Portion</Option>
                              <Option value="kg">Kg</Option>
                              <Option value="grams">Grams</Option>
                              <Option value="ml">ml</Option>
                              <Option value="liters">Liters</Option>
                              <Option value="bowl">Bowl</Option>
                              <Option value="cup">Cup</Option>
                              <Option value="slice">Slice</Option>
                              <Option value="pack">Pack</Option>
                            </Select>
                          </Div>
                        </Div>
                        <Button
                          type="button"
                          onClick={() => handleRemoveVariant(variant.localId)}
                          className="self-start rounded-full p-2 text-gray-500"
                          aria-label="Remove variant"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </Div>
                    ))}
                  </Div>
                ) : (
                  <P className="text-xs text-gray-500">No variants added. This item will use the base price only.</P>
                )}
              </Div>

              {/* Preparation Time */}
              <Div className="relative">
                <Label className="block text-xs text-gray-600 mb-1">Preparation Time</Label>
                <Div className="relative">
                  <Select
                    value={preparationTime}
                    onChange={(e) => setPreparationTime(e.target.value)}
                    className="w-full pl-4 pr-10 py-3 border border-gray-300 rounded-lg text-sm text-gray-900 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent appearance-none"
                  >
                    <Option value="">Select timing</Option>
                    <Option value="10-20 mins">10-20 mins</Option>
                    <Option value="20-25 mins">20-25 mins</Option>
                    <Option value="25-35 mins">25-35 mins</Option>
                    <Option value="35-45 mins">35-45 mins</Option>
                  </Select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 pointer-events-none" />
                </Div>
              </Div>

              {/* Order quantity limits */}
              <Div className="rounded-lg border border-gray-300 bg-gray-50 p-3">
                <P className="text-sm font-medium text-gray-900">Order quantity</P>
                <P className="mt-0.5 text-xs text-gray-500">
                  Use this when the item is priced per piece but sold in sets — e.g. price
                  one rasgulla, minimum 4.
                </P>
                <Div className="mt-3 grid grid-cols-2 gap-3">
                  <Div>
                    <Label className="block text-xs text-gray-600 mb-1">Minimum</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="99"
                      step="1"
                      value={minOrderQuantity}
                      onChange={(e) => setMinOrderQuantity(e.target.value)}
                      placeholder="1"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                  </Div>
                  <Div>
                    <Label className="block text-xs text-gray-600 mb-1">Maximum</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="99"
                      step="1"
                      value={maxOrderQuantity}
                      onChange={(e) => setMaxOrderQuantity(e.target.value)}
                      placeholder="No limit"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                  </Div>
                </Div>
                <P className="mt-2 text-[11px] text-gray-500">
                  {Number(minOrderQuantity) > 1
                    ? `Customers must add at least ${Number(minOrderQuantity)} of this item.`
                    : "Leave blank for the default (minimum 1, no maximum)."}
                </P>
              </Div>

              {/* Packaging charge — shown only while admin has packaging set to
                  "managed by restaurant". Charged per unit of this item. */}
              {packagingConfig.isEnabled && packagingConfig.mode === "RESTAURANT" ? (
                <Div className="rounded-lg border border-gray-300 bg-gray-50 p-3">
                  <Div className="flex items-center justify-between gap-3">
                    <Div className="min-w-0">
                      <P className="text-sm font-medium text-gray-900">Packaging charge</P>
                      <P className="mt-0.5 text-xs text-gray-500">
                        Added for every unit of this item at checkout
                      </P>
                    </Div>
                    <Switch
                      checked={packagingEnabled}
                      onCheckedChange={setPackagingEnabled}
                      className="data-[state=checked]:bg-[#16a34a] data-[state=unchecked]:bg-gray-300"
                    />
                  </Div>
                  {packagingEnabled ? (
                    <Div className="mt-3">
                      <Label className="block text-xs text-gray-600 mb-1">Charge per item (₹)</Label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={packagingAmount}
                        onChange={(e) => setPackagingAmount(e.target.value)}
                        placeholder="10"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                    </Div>
                  ) : null}
                </Div>
              ) : null}
              {/* <div>
                <label className="block text-xs text-gray-600 mb-1">GST</label>
                <button
                  onClick={() => setIsGstPopupOpen(true)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg text-left flex items-center justify-between bg-white hover:bg-gray-50 transition-colors"
                >
                  <span className="text-sm text-gray-900">GST {gst}%</span>
                  <ChevronDown className="w-5 h-5 text-gray-500" />
                </button>
              </div> */}
            </Div>

          </Div>

          {/* Recommend and In Stock */}
          <Div className="flex items-center justify-between py-3 border-t border-gray-200">
            <Button
              onClick={() => setIsRecommended(!isRecommended)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${isRecommended
                ? "bg-blue-100 text-blue-700"
                : "bg-gray-100 text-gray-700"
                }`}
            >
              <ThumbsUp className="w-4 h-4" />
              <Span>Recommend</Span>
            </Button>
            <Div className="flex items-center gap-2">
              <Switch
                checked={isInStock}
                onCheckedChange={setIsInStock}
                className="data-[state=checked]:bg-[#16a34a] data-[state=unchecked]:bg-gray-300"
              />
              <Span className="text-sm text-gray-700">In stock</Span>
            </Div>
          </Div>

        </Div>
        </Div>
       </Div>
      </Div>

      {/* Category Selection Popup */}
      <AnimatePresence>
        {isCategoryPopupOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCategoryPopupOpen(false)}
              className="fixed inset-0 bg-black/50 z-50"
            />
            <Div
              className="fixed inset-0 z-50 flex items-end justify-center"
              onClick={() => setIsCategoryPopupOpen(false)}
            >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="w-full bg-white rounded-t-2xl shadow-2xl flex flex-col max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <Div className="flex items-center justify-between px-4 py-4 border-b border-gray-200">
                <H2 className="text-lg font-bold text-gray-900">Select category</H2>
                <Div className="flex items-center gap-2">
                    <Button
                      onClick={() => {
                        const currentDraft = {
                          itemName,
                          category,
                          selectedCategoryId,
                          itemDescription,
                          foodType,
                          basePrice,
                          variants,
                          preparationTime,
                          images,
                        }
                        sessionStorage.setItem('item_form_draft', JSON.stringify(currentDraft))
                        setIsCategoryPopupOpen(false)
                        navigate('/food/restaurant/menu-categories', {
                          state: {
                            backTo: location.pathname,
                            id: id, // Pass current ID to help return
                          }
                        })
                      }}
                      className="p-2 rounded-lg bg-black text-white transition-colors flex items-center gap-1.5"
                      title="Add Category"
                    >
                      <Plus className="w-4 h-4" />
                      <Span className="text-sm font-medium">Add</Span>
                    </Button>
                  <Button
                    onClick={() => setIsCategoryPopupOpen(false)}
                    className="p-1 rounded-full"
                  >
                    <X className="w-5 h-5 text-gray-600" />
                  </Button>
                </Div>
              </Div>
              <Div className="flex-1 overflow-y-auto p-2">
                {loadingCategories ? (
                  <Div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-gray-600" />
                  </Div>
                ) : categories.length === 0 ? (
                  <Div className="text-center py-12 space-y-4">
                    <P className="text-sm text-gray-500">No categories available</P>
                    <Button
                      onClick={() => {
                        setIsCategoryPopupOpen(false)
                        navigate('/restaurant/menu-categories')
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-black text-white rounded-lg font-semibold transition-colors"
                    >
                      <Plus className="w-5 h-5" />
                      Add Category
                    </Button>
                  </Div>
                ) : (
                  <Div className="space-y-2">
                    {categories.map((cat) => (
                      <Button
                        key={cat.id}
                        onClick={() => handleCategorySelect(cat.id, cat.name)}
                        className={`w-full rounded-lg px-4 py-3 text-left transition-colors ${String(selectedCategoryId || "") === String(cat.id)
                          ? "bg-gray-900 text-white"
                          : "bg-gray-50 text-gray-900"
                          }`}
                      >
                        <Div className="flex items-center justify-between gap-3">
                          <Span className="text-sm font-medium">{cat.name}</Span>
                          <Span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cat.foodTypeScope === "Veg"
                            ? "border-green-200 bg-green-50 text-green-700"
                            : cat.foodTypeScope === "Non-Veg"
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-slate-200 bg-slate-100 text-slate-700"
                            }`}>
                            {cat.foodTypeScope || "Both"}
                          </Span>
                        </Div>
                      </Button>
                    ))}
                  </Div>
                )}
              </Div>
            </motion.div>
            </Div>
          </>
        )}
      </AnimatePresence>

      {/* GST Popup */}
      {/* <AnimatePresence>
        {isGstPopupOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsGstPopupOpen(false)}
              className="fixed inset-0 bg-black/50 z-50"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 bg-white rounded-t-2xl shadow-2xl z-50 max-h-[60vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-4 border-b border-gray-200">
                <h2 className="text-lg font-bold text-gray-900">Select GST</h2>
                <button
                  onClick={() => setIsGstPopupOpen(false)}
                  className="p-1 rounded-full hover:bg-gray-100"
                >
                  <X className="w-5 h-5 text-gray-600" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="space-y-2">
                  {gstOptions.map((gstValue) => (
                    <button
                      key={gstValue}
                      onClick={() => handleGstSelect(gstValue)}
                      className={`w-full text-left px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                        gst === gstValue
                          ? "bg-gray-900 text-white"
                          : "bg-gray-50 text-gray-900 hover:bg-gray-100"
                      }`}
                    >
                      {gstValue}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence> */}

      {/* Bottom Sticky Buttons */}
      <Div
        className="fixed left-0 right-0 bg-white border-t border-gray-200 z-40 bottom-16"
        style={keyboardInset > 0 ? { bottom: `${keyboardInset}px` } : undefined}
      >
        <Div className={`max-w-5xl mx-auto w-full flex gap-3 px-4 py-4 ${isNewItem ? 'justify-end' : ''}`}>
          {!isNewItem && (
            <Button
              onClick={handleDelete}
              className="flex-1 py-3 px-4 border border-black rounded-lg text-sm font-semibold text-black bg-white transition-colors"
            >
              Delete
            </Button>
          )}
          <Button
            onClick={handleSave}
            disabled={uploadingImages || isItemNameDuplicate}
            className={`${isNewItem ? 'w-full' : 'flex-1'} py-3 px-4 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${!uploadingImages && !isItemNameDuplicate
              ? "bg-orange-500 text-white"
              : "bg-gray-300 text-gray-500 cursor-not-allowed"
              }`}
          >
            {uploadingImages ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <Span>Uploading...</Span>
              </>
            ) : (
              "Save"
            )}
          </Button>
        </Div>
      </Div>
      {/* Photo Picker */}
      <ImageSourcePicker
        isOpen={isPhotoPickerOpen}
        onClose={() => setIsPhotoPickerOpen(false)}
        onFileSelect={handleImageAdd}
        title="Item Image"
        description="Choose how to upload your item image"
        fileNamePrefix="item-photo"
        galleryInputRef={fileInputRef}
      />
      <ReusableImageLibraryModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        onSelect={handleSelectLibraryImage}
        initialCategory={category}
      />

      {/* Crop Modal */}
      <AnimatePresence>
        {isCropping && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex flex-col bg-black"
          >
            <Div className="flex items-center justify-between p-4 bg-black/50 text-white z-10">
              <Button onClick={() => setIsCropping(false)} className="p-2">
                <X className="w-6 h-6" />
              </Button>
              <H2 className="text-lg font-bold">Crop Image</H2>
              <Button onClick={handleCropSave} className="px-4 py-2 bg-white text-black rounded-lg font-bold">
                Done
              </Button>
            </Div>
            <Div className="relative flex-1">
              <Cropper
                image={imageToCrop}
                crop={crop}
                zoom={zoom}
                aspect={4 / 3}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
              />
            </Div>
            <Div className="p-6 bg-black/50 z-10">
              <Div className="flex items-center gap-4">
                <Span className="text-white text-sm">Zoom</Span>
                <Input
                  type="range"
                  value={zoom}
                  min={1}
                  max={3}
                  step={0.1}
                  aria-labelledby="Zoom"
                  onChange={(e) => setZoom(e.target.value)}
                  className="flex-1 accent-white"
                />
              </Div>
            </Div>
          </motion.div>
        )}
      </AnimatePresence>
    </RestaurantPageShell>
  )
}

