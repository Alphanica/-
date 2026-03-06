/**
 * 设备信息解析器
 * 从OCR文本中提取设备信息字段
 */

// 设备信息字段定义
const DEVICE_FIELDS = [
  { key: 'deviceName', label: '设备名称', required: true },
  { key: 'model', label: '型号', required: false },
  { key: 'serialNumber', label: '序列号', required: true },
  { key: 'imei', label: 'IMEI', required: false },
  { key: 'meid', label: 'MEID', required: false },
  { key: 'systemVersion', label: '系统版本', required: false },
  { key: 'storage', label: '存储容量', required: false },
  { key: 'color', label: '颜色', required: false },
  { key: 'owner', label: '持有人', required: true },
  { key: 'seizureTime', label: '扣押时间', required: true },
  { key: 'seizureLocation', label: '扣押地点', required: false },
  { key: 'remarks', label: '备注', required: false }
]

/**
 * 解析设备信息
 * @param {string} ocrText - OCR识别的原始文本
 * @returns {Object} 解析后的设备信息
 */
function parseDeviceInfo(ocrText) {
  if (!ocrText || typeof ocrText !== 'string') {
    return createEmptyResult()
  }
  
  const result = createEmptyResult()
  const lines = ocrText.split(/\n|\r/).map(l => l.trim()).filter(l => l)
  
  // 1. 设备名称/型号识别
  result.deviceName = extractDeviceName(lines, ocrText)
  
  // 2. 型号代码识别
  result.model = extractModelCode(lines, ocrText)
  
  // 3. 序列号识别
  result.serialNumber = extractSerialNumber(lines, ocrText)
  
  // 4. IMEI识别
  result.imei = extractIMEI(lines, ocrText)
  
  // 5. MEID识别
  result.meid = extractMEID(lines, ocrText)
  
  // 6. 系统版本识别
  result.systemVersion = extractSystemVersion(lines, ocrText)
  
  // 7. 存储容量识别
  result.storage = extractStorage(lines, ocrText)
  
  // 8. 颜色识别
  result.color = extractColor(lines, ocrText)
  
  // 9. 设置默认扣押时间
  result.seizureTime = formatDateTime(new Date())
  
  return result
}

/**
 * 提取设备名称
 */
function extractDeviceName(lines, fullText) {
  // 常见设备品牌
  const brands = ['iPhone', 'iPad', 'HUAWEI', '华为', 'Xiaomi', '小米', 'OPPO', 'vivo', 'Samsung', '三星', 'Honor', '荣耀', 'Redmi', '红米', 'OnePlus', '一加', 'realme', '魅族', 'Meizu']
  
  // 方式1：从"设备名称"、"手机型号"等标签提取
  const patterns = [
    /(?:设备名称|手机型号|产品型号|型号名称)[：:\s]+([A-Za-z0-9\s\-]+(?:Pro|Max|Plus|Ultra|mini)?)/i,
    /(?:设备|手机)[：:\s]+([A-Za-z0-9\s\-]+(?:Pro|Max|Plus|Ultra|mini)?)/i
  ]
  
  for (const pattern of patterns) {
    const match = fullText.match(pattern)
    if (match && match[1]) {
      const name = match[1].trim()
      if (name.length > 2 && name.length < 50) {
        return cleanValue(name)
      }
    }
  }
  
  // 方式2：从文本中匹配品牌+型号
  for (const line of lines) {
    for (const brand of brands) {
      const pattern = new RegExp(`(${brand}[\\s\\-]*[A-Za-z0-9]*)`, 'i')
      const match = line.match(pattern)
      if (match && match[1]) {
        const name = match[1].trim()
        if (name.length > brand.length) {
          return cleanValue(name)
        }
      }
    }
  }
  
  // 方式3：查找包含数字的行（可能是型号）
  for (const line of lines) {
    const match = line.match(/([A-Za-z]+[\s\-]?\d+[\s\-]?(?:Pro|Max|Plus|Ultra|mini)?)/i)
    if (match && match[1] && match[1].length > 3) {
      return cleanValue(match[1])
    }
  }
  
  return ''
}

/**
 * 提取型号代码
 */
function extractModelCode(lines, fullText) {
  // iPhone型号代码: Axxxx
  const iphoneModel = fullText.match(/\b(A\d{4})\b/)
  if (iphoneModel) return iphoneModel[1]
  
  // 华为型号代码: XXX-XXXX
  const huaweiModel = fullText.match(/\b([A-Z]{3}-[A-Z0-9]{3,})\b/)
  if (huaweiModel) return huaweiModel[1]
  
  // 小米型号代码: 数字串
  const xiaomiModel = fullText.match(/\b(\d{5,6}[A-Z]{0,2})\b/)
  if (xiaomiModel) return xiaomiModel[1]
  
  // 从"型号"标签提取
  const modelMatch = fullText.match(/(?:型号|Model)[：:\s]+([A-Za-z0-9\-]+)/i)
  if (modelMatch && modelMatch[1]) {
    return cleanValue(modelMatch[1])
  }
  
  return ''
}

/**
 * 提取序列号
 */
function extractSerialNumber(lines, fullText) {
  // 方式1：从"序列号"标签提取
  const snPatterns = [
    /(?:序列号|Serial\s*(?:No\.?|Number)?|S\/N|SN)[：:\s]+([A-Za-z0-9\/\-]+)/i,
    /(?:序列号|Serial)[：:\s]*\n?\s*([A-Za-z0-9\/\-]{8,})/i
  ]
  
  for (const pattern of snPatterns) {
    const match = fullText.match(pattern)
    if (match && match[1]) {
      const sn = cleanValue(match[1])
      if (sn.length >= 8 && sn.length <= 20) {
        return sn
      }
    }
  }
  
  // 方式2：查找可能是序列号的字符串（8-20位字母数字组合）
  for (const line of lines) {
    // 排除已知的IMEI/MEID
    if (/^\d{15}$/.test(line) || /^[A-F0-9]{14}$/i.test(line)) {
      continue
    }
    
    const match = line.match(/\b([A-Za-z0-9]{10,18})\b/)
    if (match && match[1]) {
      // 排除纯数字（可能是IMEI）
      if (!/^\d+$/.test(match[1])) {
        return match[1]
      }
    }
  }
  
  return ''
}

/**
 * 提取IMEI
 */
function extractIMEI(lines, fullText) {
  // IMEI是15位数字
  const imeiPatterns = [
    /(?:IMEI[\s\d]*[：:\s]+)(\d{15})/i,
    /(?:IMEI[\s\d]*[：:\s]*\n?\s*)(\d{15})/i,
    /\b(\d{15})\b/
  ]
  
  for (const pattern of imeiPatterns) {
    const match = fullText.match(pattern)
    if (match && match[1]) {
      // 验证IMEI校验位
      if (validateIMEI(match[1])) {
        return match[1]
      }
    }
  }
  
  return ''
}

/**
 * 验证IMEI校验位
 */
function validateIMEI(imei) {
  if (imei.length !== 15) return false
  
  let sum = 0
  for (let i = 0; i < 14; i++) {
    let digit = parseInt(imei[i])
    if (i % 2 === 1) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  
  const checkDigit = (10 - (sum % 10)) % 10
  return checkDigit === parseInt(imei[14])
}

/**
 * 提取MEID
 */
function extractMEID(lines, fullText) {
  // MEID是14位十六进制字符
  const meidPatterns = [
    /(?:MEID[\s]*[：:\s]+)([A-F0-9]{14})/i,
    /(?:MEID[\s]*[：:\s]*\n?\s*)([A-F0-9]{14})/i,
    /\b([A-F0-9]{14})\b/i
  ]
  
  for (const pattern of meidPatterns) {
    const match = fullText.match(pattern)
    if (match && match[1]) {
      return match[1].toUpperCase()
    }
  }
  
  return ''
}

/**
 * 提取系统版本
 */
function extractSystemVersion(lines, fullText) {
  // iOS版本
  const iosMatch = fullText.match(/iOS\s*[\d.]+/i)
  if (iosMatch) return iosMatch[0]
  
  // Android版本
  const androidMatch = fullText.match(/Android\s*[\d.]+/i)
  if (androidMatch) return androidMatch[0]
  
  // HarmonyOS版本
  const harmonyMatch = fullText.match(/HarmonyOS\s*[\d.]+/i)
  if (harmonyMatch) return harmonyMatch[0]
  
  // MIUI版本
  const miuiMatch = fullText.match(/MIUI\s*[\d.]+/i)
  if (miuiMatch) return miuiMatch[0]
  
  // 通用版本
  const versionMatch = fullText.match(/(?:系统版本|软件版本|版本)[：:\s]+([\d.]+)/i)
  if (versionMatch && versionMatch[1]) {
    return versionMatch[1]
  }
  
  return ''
}

/**
 * 提取存储容量
 */
function extractStorage(lines, fullText) {
  // 匹配 xxxGB 或 xxxTB
  const storagePatterns = [
    /(\d+)\s*[GT]B/i,
    /(?:存储|容量|总容量|存储空间)[：:\s]*(\d+)\s*[GT]B/i,
    /(\d+)\s*GB\s*(?:存储|容量)/i
  ]
  
  for (const pattern of storagePatterns) {
    const match = fullText.match(pattern)
    if (match && match[1]) {
      const size = parseInt(match[1])
      if (size >= 8 && size <= 2048) {
        return size + 'GB'
      }
    }
  }
  
  return ''
}

/**
 * 提取颜色
 */
function extractColor(lines, fullText) {
  // 常见颜色
  const colors = ['黑色', '白色', '金色', '银色', '灰色', '蓝色', '红色', '绿色', '紫色', '粉色', '黄色', '橙色', '深空灰', '深空黑', '星光色', '远峰蓝', '苍岭绿']
  
  // 从"颜色"标签提取
  const colorMatch = fullText.match(/(?:颜色|外观)[：:\s]+([\u4e00-\u9fa5]+)/)
  if (colorMatch && colorMatch[1]) {
    return colorMatch[1].trim()
  }
  
  // 匹配常见颜色
  for (const color of colors) {
    if (fullText.includes(color)) {
      return color
    }
  }
  
  return ''
}

/**
 * 创建空结果对象
 */
function createEmptyResult() {
  return {
    deviceName: '',
    model: '',
    serialNumber: '',
    imei: '',
    meid: '',
    systemVersion: '',
    storage: '',
    color: '',
    owner: '',
    seizureTime: '',
    seizureLocation: '',
    remarks: ''
  }
}

/**
 * 清理提取的值
 */
function cleanValue(value) {
  if (!value) return ''
  return value.trim()
    .replace(/[\s\n\r]+/g, ' ')
    .replace(/[：:]$/, '')
    .replace(/^[\s：:]+/, '')
}

/**
 * 格式化日期时间
 */
function formatDateTime(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

/**
 * 验证设备信息
 */
function validateDeviceInfo(info) {
  const errors = []
  
  if (!info.deviceName || info.deviceName.trim() === '') {
    errors.push('设备名称不能为空')
  }
  if (!info.serialNumber || info.serialNumber.trim() === '') {
    errors.push('序列号不能为空')
  }
  if (!info.owner || info.owner.trim() === '') {
    errors.push('持有人不能为空')
  }
  if (!info.seizureTime || info.seizureTime.trim() === '') {
    errors.push('扣押时间不能为空')
  }
  
  return {
    valid: errors.length === 0,
    errors
  }
}

module.exports = {
  parseDeviceInfo,
  validateDeviceInfo,
  DEVICE_FIELDS
}
