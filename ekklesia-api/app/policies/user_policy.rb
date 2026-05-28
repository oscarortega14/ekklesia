class UserPolicy < ApplicationPolicy
  def index?
    user.superadmin? || user.lead_pastor? || user.pastor?
  end

  def show?
    user.superadmin? ||
      user.lead_pastor? ||
      user.pastor? ||
      record.id == user.id
  end

  def create?
    return true if user.superadmin? || user.lead_pastor?
    # Pastor can create assistants for their own church
    user.pastor? && record.is_a?(User) && !record.persisted? && record.assistant?
  end

  def update?
    return true if user.superadmin? || record.id == user.id
    return true if user.lead_pastor? && manageable_by_lead_pastor?
    user.pastor? && manageable_by_pastor?
  end

  def destroy?
    return false if record.id == user.id
    return true if user.superadmin?
    return true if user.lead_pastor? && manageable_by_lead_pastor?
    user.pastor? && manageable_by_pastor?
  end

  private

  # Lead pastor manages any non-superadmin user within their own ministry.
  def manageable_by_lead_pastor?
    !record.superadmin? && record.ministry_id.present? && record.ministry_id == user.ministry_id
  end

  # Pastor manages assistants assigned to their own church.
  def manageable_by_pastor?
    record.assistant? && record.church_id.present? && record.church_id == user.church_id
  end
end
